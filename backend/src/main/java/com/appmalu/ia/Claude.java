package com.appmalu.ia;

import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.function.Consumer;

import com.anthropic.client.AnthropicClient;
import com.anthropic.core.http.StreamResponse;
import com.anthropic.errors.AnthropicServiceException;
import com.anthropic.helpers.MessageAccumulator;
import com.anthropic.models.messages.Message;
import com.anthropic.models.messages.MessageCreateParams;
import com.anthropic.models.messages.OutputConfig;
import com.anthropic.models.messages.RawMessageStreamEvent;
import com.appmalu.cola.ErrorDefinitivo;
import org.springframework.ai.anthropic.AnthropicChatModel;
import org.springframework.ai.anthropic.AnthropicChatOptions;
import org.springframework.ai.anthropic.AnthropicSetup;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.metadata.Usage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Único lugar desde el que se llama a la IA: controla el tope mensual y anota cada gasto. */
@Component
public class Claude {

	private static final String MODELO = "claude-haiku-5-5";

	/** El del chat y los guiones, donde importa más cómo escribe. */
	public static final String CHAT = "claude-sonnet-5-6";

	public static final int MAXIMO_CHAT = 10_000;

	/** Incluye lo que el modelo piensa antes de responder. */
	private static final int MAXIMO_SALIDA = 16_000;

	private final GastoRepository gastos;

	private final String url;

	private final String clave;

	private final double tope;

	/** Se crea con el primer pedido: la app tiene que abrir aunque falte la clave. */
	private AnthropicClient cliente;

	Claude(GastoRepository gastos, @Value("${appmalu.anthropic.url}") String url,
			@Value("${appmalu.anthropic.clave}") String clave,
			@Value("${appmalu.anthropic.tope-mensual}") double tope) {
		this.gastos = gastos;
		this.url = url;
		this.clave = clave.strip();
		this.tope = tope;
	}

	/**
	 * Un pedido suelto que devuelve JSON con la forma pedida.
	 * @param uso para qué es, para el registro de gastos
	 */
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
		int entrada = consumo.getPromptTokens();
		int salida = consumo.getCompletionTokens();
		gastos.anotar(uso, MODELO, entrada, salida, Precio.HAIKU.costo(entrada, salida));

		String fin = respuesta.getResult().getMetadata().getFinishReason();
		String texto = respuesta.getResult().getOutput().getText();
		return switch (fin == null ? "" : fin.toLowerCase(Locale.ROOT)) {
			case "end_turn" -> texto;
			case "refusal" -> throw new ErrorDefinitivo("La IA no quiso leer este material.");
			case "max_tokens" -> throw new ErrorDefinitivo("El material es demasiado largo. Probá subirlo en partes.");
			default -> throw new IOException("Respuesta de la IA sin terminar: " + fin);
		};
	}

	/**
	 * Una vuelta de conversación, con el modelo del chat.
	 * @param letras largo aproximado de todo lo que se manda, para el tope
	 * @param alEscribir recibe el texto a medida que llega
	 */
	public Message conversar(String uso, MessageCreateParams pedido, int letras, Consumer<String> alEscribir)
			throws IOException {
		controlar(Precio.SONNET, letras, MAXIMO_CHAT);
		MessageAccumulator acumulado = MessageAccumulator.create();
		try (StreamResponse<RawMessageStreamEvent> eventos = cliente().messages().createStreaming(pedido)) {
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
		long escritos = consumo.cacheCreationInputTokens().orElse(0L);
		long leidos = consumo.cacheReadInputTokens().orElse(0L);
		int entrada = (int) consumo.inputTokens();
		int salida = (int) consumo.outputTokens();
		gastos.anotar(uso, CHAT, (int) (entrada + escritos + leidos), salida,
				Precio.SONNET.costo(entrada, salida) + Precio.SONNET.costoCache(escritos, leidos));
		return r;
	}

	/** Antes de gastar: que haya clave y que el pedido entre en lo que queda del mes. */
	private void controlar(Precio precio, int letras, int maximoSalida) {
		if (clave.isEmpty()) {
			throw new ErrorDefinitivo("Falta la clave de Anthropic en la configuración (.env).");
		}
		// Por lo alto: en español hay unas 3 letras por token.
		if (gastos.delMes() + precio.costo(letras / 2, maximoSalida) > tope) {
			throw new ErrorDefinitivo(String.format(Locale.of("es", "AR"),
					"Se llegó al tope de gasto en IA de este mes (USD %.2f). Se puede seguir el mes que viene o subirlo en el archivo .env.",
					tope));
		}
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
