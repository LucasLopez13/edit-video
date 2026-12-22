package com.appmalu.ia;

import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Consumer;

import com.anthropic.client.AnthropicClient;
import com.anthropic.core.JsonValue;
import com.anthropic.core.http.StreamResponse;
import com.anthropic.errors.AnthropicServiceException;
import com.anthropic.helpers.MessageAccumulator;
import com.anthropic.models.messages.CacheControlEphemeral;
import com.anthropic.models.messages.ContentBlock;
import com.anthropic.models.messages.ContentBlockParam;
import com.anthropic.models.messages.Message;
import com.anthropic.models.messages.MessageCreateParams;
import com.anthropic.models.messages.MessageParam;
import com.anthropic.models.messages.OutputConfig;
import com.anthropic.models.messages.RawMessageStreamEvent;
import com.anthropic.models.messages.StopReason;
import com.anthropic.models.messages.TextBlockParam;
import com.anthropic.models.messages.Tool;
import com.anthropic.models.messages.ToolResultBlockParam;
import com.anthropic.models.messages.ToolUseBlock;
import com.appmalu.cola.ErrorDefinitivo;
import org.springframework.ai.anthropic.AnthropicChatModel;
import org.springframework.ai.anthropic.AnthropicChatOptions;
import org.springframework.ai.anthropic.AnthropicSetup;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.metadata.Usage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.prompt.Prompt;

/** La IA de Anthropic. */
class Claude implements Ia {

	private static final String MODELO = "claude-haiku-5-5";

	/** El del chat y los guiones, donde importa más cómo escribe. */
	private static final String CHAT = "claude-sonnet-5-6";

	private static final int MAXIMO_CHAT = 10_000;

	/** Incluye lo que el modelo piensa antes de responder. */
	private static final int MAXIMO_SALIDA = 16_000;

	private final Presupuesto presupuesto;

	private final String url;

	private final String clave;

	/** Se crea con el primer pedido: la app tiene que abrir aunque falte la clave. */
	private AnthropicClient cliente;

	Claude(Presupuesto presupuesto, String url, String clave) {
		this.presupuesto = presupuesto;
		this.url = url;
		this.clave = clave;
	}

	@Override
	public String empresa() {
		return "Anthropic";
	}

	@Override
	public boolean compartida() {
		return false;
	}

	@Override
	public String pedirJson(String uso, String sistema, String pedido, String esquema) throws IOException {
		controlar(Precio.HAIKU, sistema.length() + pedido.length() + esquema.length(), MAXIMO_SALIDA);
		ChatResponse respuesta = llamar(new Prompt(List.of(new SystemMessage(sistema), new UserMessage(pedido)),
				AnthropicChatOptions.builder()
					.model(MODELO)
					.maxTokens(MAXIMO_SALIDA)
					.effort(OutputConfig.Effort.MEDIUM)
					.outputSchema(esquema)
					.build()));
		// Se cobra aunque la respuesta no sirva.
		Usage consumo = respuesta.getMetadata().getUsage();
		presupuesto.anotar(uso, MODELO, Precio.HAIKU, consumo.getPromptTokens(), 0, 0, consumo.getCompletionTokens());

		String fin = respuesta.getResult().getMetadata().getFinishReason();
		String texto = respuesta.getResult().getOutput().getText();
		return switch (fin == null ? "" : fin.toLowerCase(Locale.ROOT)) {
			case "end_turn" -> texto;
			case "refusal" -> throw new ErrorDefinitivo("La IA no quiso leer este material.");
			case "max_tokens" -> throw new ErrorDefinitivo("El material es demasiado largo. Probá subirlo en partes.");
			default -> throw new IOException("Respuesta de la IA sin terminar: " + fin);
		};
	}

	@Override
	public Charla conversar(String uso, String sistema, String contexto, List<Herramienta> herramientas,
			List<Turno> historia) {
		return new CharlaClaude(uso, sistema, contexto, herramientas, historia);
	}

	private class CharlaClaude implements Charla {

		private final String uso;

		private final MessageCreateParams.Builder pedido;

		/** Largo aproximado de todo lo que se manda, para el tope. */
		private int letras;

		CharlaClaude(String uso, String sistema, String contexto, List<Herramienta> herramientas, List<Turno> historia) {
			this.uso = uso;
			var cache = CacheControlEphemeral.builder().build();
			pedido = MessageCreateParams.builder()
				.model(CHAT)
				.maxTokens(MAXIMO_CHAT)
				.outputConfig(OutputConfig.builder().effort(OutputConfig.Effort.MEDIUM).build())
				.systemOfTextBlockParams(List.of(
						// Igual en todas las conversaciones: queda en caché junto con las herramientas.
						TextBlockParam.builder().text(sistema).cacheControl(cache).build(),
						TextBlockParam.builder().text(contexto).build()))
				// Y también lo ya hablado, para la próxima vuelta.
				.cacheControl(cache);
			herramientas.forEach((h) -> pedido.addTool(tool(h)));
			letras = sistema.length() + contexto.length() + 6000;
			for (Turno t : historia) {
				if (t.deElla()) {
					pedido.addUserMessage(t.texto());
				}
				else {
					pedido.addAssistantMessage(t.texto());
				}
				letras += t.texto().length();
			}
		}

		@Override
		public Vuelta seguir(Consumer<String> alEscribir, Runnable alEmpezarDeNuevo) throws IOException {
			controlar(Precio.SONNET, letras, MAXIMO_CHAT);
			MessageAccumulator acumulado = MessageAccumulator.create();
			try (StreamResponse<RawMessageStreamEvent> eventos = cliente().messages().createStreaming(pedido.build())) {
				eventos.stream()
					.peek(acumulado::accumulate)
					.flatMap((e) -> e.contentBlockDelta().stream())
					.flatMap((d) -> d.delta().text().stream())
					.forEach((t) -> alEscribir.accept(t.text()));
			}
			catch (AnthropicServiceException e) {
				throw traducir(e);
			}
			Message r = acumulado.message();
			var consumo = r.usage();
			presupuesto.anotar(uso, CHAT, Precio.SONNET, (int) consumo.inputTokens(),
					consumo.cacheCreationInputTokens().orElse(0L), consumo.cacheReadInputTokens().orElse(0L),
					(int) consumo.outputTokens());
			String fin = r.stopReason().map(StopReason::asString).orElse("");
			return switch (fin) {
				case "end_turn" -> new Vuelta(Fin.LISTO, List.of());
				case "max_tokens" -> new Vuelta(Fin.LARGO, List.of());
				case "refusal" -> new Vuelta(Fin.NEGADA, List.of());
				case "tool_use" -> {
					// Va tal cual llegó: la IA necesita sus propios bloques de pensamiento para seguir.
					pedido.addMessage(r);
					letras += (int) consumo.outputTokens() * 3;
					yield new Vuelta(Fin.USAR,
							r.content()
								.stream()
								.filter(ContentBlock::isToolUse)
								.map((b) -> uso(b.asToolUse()))
								.toList());
				}
				default -> throw new IOException("Respuesta de la IA sin terminar: " + fin);
			};
		}

		@Override
		public void agregar(List<Resultado> resultados) {
			pedido.addMessage(MessageParam.ofUserOfContentBlockParams(resultados.stream()
				.map((r) -> ContentBlockParam.ofToolResult(ToolResultBlockParam.builder()
					.toolUseId(r.uso().id())
					.content(r.texto())
					.isError(r.error())
					.build()))
				.toList()));
			resultados.forEach((r) -> letras += r.texto().length());
		}

	}

	@SuppressWarnings("unchecked")
	private static Uso uso(ToolUseBlock b) {
		Map<String, Object> datos = b._input().convert(Map.class);
		return new Uso(b.id(), b.name(), datos == null ? Map.of() : datos);
	}

	@SuppressWarnings("unchecked")
	private static Tool tool(Herramienta h) {
		var propiedades = Tool.InputSchema.Properties.builder();
		((Map<String, Object>) h.esquema().get("properties"))
			.forEach((campo, tipo) -> propiedades.putAdditionalProperty(campo, JsonValue.from(tipo)));
		return Tool.builder()
			.name(h.nombre())
			.description(h.descripcion())
			.inputSchema(Tool.InputSchema.builder()
				.properties(propiedades.build())
				.required((List<String>) h.esquema().get("required"))
				.build())
			.build();
	}

	private void controlar(Precio precio, int letras, int maximoSalida) {
		if (clave.isEmpty()) {
			throw new ErrorDefinitivo("Falta la clave de Anthropic en la configuración (.env).");
		}
		presupuesto.controlar(precio, letras, maximoSalida);
	}

	private ChatResponse llamar(Prompt prompt) throws IOException {
		try {
			return AnthropicChatModel.builder().anthropicClient(cliente()).build().call(prompt);
		}
		catch (AnthropicServiceException e) {
			throw traducir(e);
		}
	}

	private static IOException traducir(AnthropicServiceException e) {
		if (e.statusCode() == 401 || e.statusCode() == 403) {
			throw new ErrorDefinitivo("Anthropic rechazó la clave. Revisala en el archivo .env.");
		}
		if (e.statusCode() == 402 || String.valueOf(e.getMessage()).contains("credit balance")) {
			throw new ErrorDefinitivo("Se terminó el saldo de la cuenta de Anthropic.");
		}
		return new IOException("Anthropic respondió " + e.statusCode(), e);
	}

	private synchronized AnthropicClient cliente() {
		if (cliente == null) {
			cliente = AnthropicSetup.setupSyncClient(url, clave, Duration.ofMinutes(5), 2, null, null);
		}
		return cliente;
	}

}
