package com.appmalu.ia;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.appmalu.cola.ErrorDefinitivo;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * La IA de Google, por su API REST (generateContent). Con el plan gratis no se cobra, pero hay un límite de
 * pedidos y Google puede usar lo que se manda.
 */
class Gemini implements Ia {

	private static final Logger log = LoggerFactory.getLogger(Gemini.class);

	/** El del chat y los guiones: usa bien las herramientas. */
	private static final String CHAT = "gemini-3.8-flash";

	/** Para leer documentos y resumir. */
	private static final String MODELO = "gemini-3.5-flash-lite";

	/** Los dos incluyen lo que el modelo piensa antes de responder. */
	private static final int MAXIMO_CHAT = 10_000;

	private static final int MAXIMO_SALIDA = 16_000;

	private static final int INTENTOS = 3;

	/** Si Google pide esperar más que esto, se avisa en vez de esperar. */
	private static final Duration ESPERA_MAXIMA = Duration.ofSeconds(40);

	private static final Duration LIMITE = Duration.ofMinutes(5);

	private static final Pattern DEMORA = Pattern.compile("\"retryDelay\"\\s*:\\s*\"(\\d+)(?:\\.\\d+)?s\"");

	private final Presupuesto presupuesto;

	private final JsonMapper json;

	private final String url;

	private final String clave;

	private final boolean pago;

	private final Duration espera;

	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();

	Gemini(Presupuesto presupuesto, JsonMapper json, String url, String clave, boolean pago, Duration espera) {
		this.presupuesto = presupuesto;
		this.json = json;
		this.url = url;
		this.clave = clave;
		this.pago = pago;
		this.espera = espera;
	}

	@Override
	public String empresa() {
		return "Google";
	}

	@Override
	public boolean compartida() {
		return !pago;
	}

	@Override
	public String pedirJson(String uso, String sistema, String pedido, String esquema) throws IOException {
		Precio precio = pago ? Precio.GEMINI_LITE : Precio.GRATIS;
		controlar(precio, sistema.length() + pedido.length() + esquema.length(), MAXIMO_SALIDA);
		Map<String, Object> cuerpo = Map.of("systemInstruction", texto(null, sistema), "contents",
				List.of(texto("user", pedido)), "generationConfig",
				Map.of("maxOutputTokens", MAXIMO_SALIDA, "thinkingConfig", Map.of("thinkingLevel", "medium"),
						"responseMimeType", "application/json", "responseJsonSchema", json.readTree(esquema)));
		StringBuilder texto = new StringBuilder();
		Llegado r = pedir(uso, MODELO, precio, cuerpo, texto::append);
		return switch (r.fin()) {
			case LISTO -> texto.toString();
			case NEGADA -> throw new ErrorDefinitivo("La IA no quiso leer este material.");
			case LARGO -> throw new ErrorDefinitivo("El material es demasiado largo. Probá subirlo en partes.");
			case USAR -> throw new IOException("La IA pidió una herramienta que no tenía");
		};
	}

	@Override
	public Charla conversar(String uso, String sistema, String contexto, List<Herramienta> herramientas,
			List<Turno> historia) {
		return new CharlaGemini(uso, sistema, contexto, herramientas, historia);
	}

	private class CharlaGemini implements Charla {

		private final String uso;

		private final Map<String, Object> cuerpo = new LinkedHashMap<>();

		private final List<Object> contenidos = new ArrayList<>();

		/** Largo aproximado de todo lo que se manda, para el tope. */
		private int letras;

		CharlaGemini(String uso, String sistema, String contexto, List<Herramienta> herramientas, List<Turno> historia) {
			this.uso = uso;
			for (Turno t : historia) {
				contenidos.add(texto(t.deElla() ? "user" : "model", t.texto()));
				letras += t.texto().length();
			}
			letras += sistema.length() + contexto.length() + 6000;
			cuerpo.put("systemInstruction", texto(null, sistema + "\n\n" + contexto));
			cuerpo.put("tools", List.of(Map.of("functionDeclarations", herramientas.stream().map(Gemini::funcion).toList())));
			cuerpo.put("contents", contenidos);
			cuerpo.put("generationConfig",
					Map.of("maxOutputTokens", MAXIMO_CHAT, "thinkingConfig", Map.of("thinkingLevel", "medium")));
		}

		@Override
		public Vuelta seguir(Consumer<String> alEscribir) throws IOException {
			Precio precio = pago ? Precio.GEMINI_FLASH : Precio.GRATIS;
			controlar(precio, letras, MAXIMO_CHAT);
			Llegado r = pedir(uso, CHAT, precio, cuerpo, alEscribir);
			if (r.fin() == Fin.USAR) {
				// Las partes van tal cual llegaron: sin su firma, Google rechaza la vuelta siguiente.
				contenidos.add(Map.of("role", "model", "parts", r.partes()));
				letras += r.partes().toString().length();
			}
			return new Vuelta(r.fin(), r.usos());
		}

		@Override
		public void agregar(List<Resultado> resultados) {
			contenidos.add(Map.of("role", "user", "parts", resultados.stream().map((r) -> {
				Map<String, Object> respuesta = new LinkedHashMap<>();
				if (r.uso().id() != null) {
					respuesta.put("id", r.uso().id());
				}
				respuesta.put("name", r.uso().nombre());
				respuesta.put("response", Map.of(r.error() ? "error" : "result", r.texto()));
				return Map.of("functionResponse", respuesta);
			}).toList()));
			resultados.forEach((r) -> letras += r.texto().length());
		}

	}

	/** Una respuesta completa. */
	private record Llegado(Fin fin, List<JsonNode> partes, List<Uso> usos) {
	}

	private Llegado pedir(String uso, String modelo, Precio precio, Map<String, Object> cuerpo,
			Consumer<String> alEscribir) throws IOException {
		HttpRequest pedido = HttpRequest
			.newBuilder(URI.create(url + "/v1beta/models/" + modelo + ":streamGenerateContent?alt=sse"))
			.timeout(LIMITE)
			.header("Content-Type", "application/json")
			.header("x-goog-api-key", clave)
			.POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(cuerpo)))
			.build();
		try (InputStream datos = mandar(pedido)) {
			// El límite del pedido no cubre una respuesta que se queda por la mitad.
			var corte = CompletableFuture.runAsync(() -> cerrar(datos),
					CompletableFuture.delayedExecutor(LIMITE.toSeconds(), TimeUnit.SECONDS));
			try {
				return leer(uso, modelo, precio, datos, alEscribir);
			}
			finally {
				corte.cancel(false);
			}
		}
	}

	private Llegado leer(String uso, String modelo, Precio precio, InputStream datos, Consumer<String> alEscribir)
			throws IOException {
		List<JsonNode> partes = new ArrayList<>();
		List<Uso> usos = new ArrayList<>();
		String fin = "";
		boolean bloqueado = false;
		JsonNode consumo = json.createObjectNode();
		var renglones = new BufferedReader(new InputStreamReader(datos, StandardCharsets.UTF_8));
		try {
			for (String renglon; (renglon = renglones.readLine()) != null;) {
				if (!renglon.startsWith("data:")) {
					continue;
				}
				JsonNode pedazo = json.readTree(renglon.substring(5));
				if (pedazo.has("error")) {
					throw traducir(pedazo.path("error").path("code").asInt(500), pedazo.toString());
				}
				bloqueado |= pedazo.path("promptFeedback").has("blockReason");
				if (pedazo.has("usageMetadata")) {
					// Viene acumulado: vale el último.
					consumo = pedazo.path("usageMetadata");
				}
				JsonNode candidato = pedazo.path("candidates").path(0);
				fin = candidato.path("finishReason").asString(fin);
				for (JsonNode parte : candidato.path("content").path("parts")) {
					String texto = parte.path("text").asString("");
					if (parte.has("functionCall")) {
						usos.add(uso(parte.path("functionCall")));
					}
					else if (texto.isEmpty() && !parte.has("thoughtSignature")) {
						continue;
					}
					partes.add(parte);
					if (!texto.isEmpty() && !parte.path("thought").asBoolean(false)) {
						alEscribir.accept(texto);
					}
				}
			}
		}
		finally {
			int leidos = consumo.path("cachedContentTokenCount").asInt(0);
			presupuesto.anotar(uso, modelo, precio, consumo.path("promptTokenCount").asInt(0) - leidos, 0, leidos,
					consumo.path("candidatesTokenCount").asInt(0) + consumo.path("thoughtsTokenCount").asInt(0));
		}
		if (bloqueado) {
			return new Llegado(Fin.NEGADA, partes, List.of());
		}
		return switch (fin) {
			case "STOP" -> new Llegado(usos.isEmpty() ? Fin.LISTO : Fin.USAR, partes, usos);
			case "MAX_TOKENS" -> new Llegado(Fin.LARGO, partes, List.of());
			case "SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII" ->
				new Llegado(Fin.NEGADA, partes, List.of());
			default -> throw new IOException("Respuesta de la IA sin terminar: " + fin);
		};
	}

	/** Reintenta lo pasajero, siempre antes de que empiece la respuesta. */
	private InputStream mandar(HttpRequest pedido) throws IOException {
		for (int intento = 1;; intento++) {
			try {
				HttpResponse<InputStream> r = http.send(pedido, HttpResponse.BodyHandlers.ofInputStream());
				if (r.statusCode() == 200) {
					return r.body();
				}
				String error;
				try (InputStream cuerpo = r.body()) {
					error = new String(cuerpo.readAllBytes(), StandardCharsets.UTF_8);
				}
				Duration cuanto = demora(error, intento);
				boolean pasajero = r.statusCode() == 408 || r.statusCode() >= 500
						|| (r.statusCode() == 429 && !delDia(error));
				if (!pasajero || intento == INTENTOS || cuanto.compareTo(ESPERA_MAXIMA) > 0) {
					throw traducir(r.statusCode(), error);
				}
				log.info("Google respondió {}: se reintenta en {} ms", r.statusCode(), cuanto.toMillis());
				Thread.sleep(cuanto);
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new IOException("Se interrumpió el pedido a la IA", e);
			}
		}
	}

	/** Lo que pide Google o, si no lo dice, cada vez más. */
	private Duration demora(String error, int intento) {
		Matcher m = DEMORA.matcher(error);
		return m.find() ? Duration.ofSeconds(Long.parseLong(m.group(1)) + 1) : espera.multipliedBy(1L << (2 * (intento - 1)));
	}

	private static boolean delDia(String error) {
		return error.contains("PerDay");
	}

	private static IOException traducir(int codigo, String error) {
		// Sin el pedido: el registro no tiene que guardar lo que ella escribe.
		log.warn("Google respondió {}: {}", codigo, error.length() > 1000 ? error.substring(0, 1000) : error);
		if (codigo == 401 || codigo == 403 || error.contains("API_KEY_INVALID")) {
			throw new ErrorDefinitivo("Google rechazó la clave de Gemini. Revisala en el archivo .env.");
		}
		if (codigo == 402) {
			throw new ErrorDefinitivo("Se terminó el saldo de la cuenta de Google.");
		}
		if (codigo == 429) {
			throw new ErrorDefinitivo(delDia(error)
					? "Se llegó al límite de uso de Gemini por hoy. Se renueva a la madrugada."
					: "Se llegó al límite de uso de Gemini. Esperá unos minutos y probá de nuevo. Si sigue igual, es el límite del día y se renueva a la madrugada.");
		}
		if (codigo == 503) {
			throw new ErrorDefinitivo("Gemini está saturado en este momento. Probá de nuevo en unos minutos.");
		}
		return new IOException("Google respondió " + codigo);
	}

	private void controlar(Precio precio, int letras, int maximoSalida) {
		if (clave.isEmpty()) {
			throw new ErrorDefinitivo("Falta la clave de Gemini en la configuración (.env).");
		}
		presupuesto.controlar(precio, letras, maximoSalida);
	}

	@SuppressWarnings("unchecked")
	private Uso uso(JsonNode funcion) {
		return new Uso(funcion.path("id").asString(null), funcion.path("name").asString(""),
				funcion.has("args") ? json.convertValue(funcion.path("args"), Map.class) : Map.of());
	}

	private static Map<String, Object> funcion(Herramienta h) {
		Map<String, Object> f = new LinkedHashMap<>();
		f.put("name", h.nombre());
		f.put("description", h.descripcion());
		// Google no acepta un objeto sin campos.
		if (!((Map<?, ?>) h.esquema().get("properties")).isEmpty()) {
			f.put("parameters", h.esquema());
		}
		return f;
	}

	private static Map<String, Object> texto(String rol, String texto) {
		var partes = List.of(Map.of("text", texto));
		return rol == null ? Map.of("parts", partes) : Map.of("role", rol, "parts", partes);
	}

	private static void cerrar(InputStream datos) {
		try {
			datos.close();
		}
		catch (IOException e) {
			// Ya estaba cerrada.
		}
	}

}
