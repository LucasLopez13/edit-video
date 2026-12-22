package com.appmalu.ia;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.CopyOnWriteArrayList;

import com.appmalu.TestcontainersConfiguration;
import com.appmalu.cola.ErrorDefinitivo;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Con un servidor local que hace de Google. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class GeminiTest {

	private record Respuesta(int codigo, String cuerpo) {
	}

	private record Pedido(String ruta, String clave, JsonNode cuerpo) {
	}

	private static final JsonMapper JSON = new JsonMapper();

	private static final String ESQUEMA = """
			{"type":"object","properties":{"resumen":{"type":"string"}},"required":["resumen"],"additionalProperties":false}""";

	/** Google acepta el pedido y después avisa que no puede seguir. */
	private static final String CORTE = "{\"error\":{\"code\":503,\"message\":\"no\",\"status\":\"UNAVAILABLE\"}}";

	private static final Queue<Respuesta> respuestas = new ConcurrentLinkedQueue<>();

	private static final List<Pedido> pedidos = new CopyOnWriteArrayList<>();

	private static String url;

	@DynamicPropertySource
	static void google(DynamicPropertyRegistry r) throws IOException {
		HttpServer servidor = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		servidor.createContext("/", (pedido) -> {
			pedidos.add(new Pedido(pedido.getRequestURI().toString(), pedido.getRequestHeaders().getFirst("x-goog-api-key"),
					JSON.readTree(pedido.getRequestBody().readAllBytes())));
			Respuesta respuesta = respuestas.remove();
			byte[] cuerpo = respuesta.cuerpo().getBytes(StandardCharsets.UTF_8);
			pedido.sendResponseHeaders(respuesta.codigo(), cuerpo.length);
			pedido.getResponseBody().write(cuerpo);
			pedido.close();
		});
		servidor.start();
		url = "http://127.0.0.1:" + servidor.getAddress().getPort();
		r.add("appmalu.gemini.url", () -> url);
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	Ia ia;

	@Autowired
	Presupuesto presupuesto;

	@BeforeEach
	void preparar() {
		respuestas.clear();
		pedidos.clear();
		// Que no recuerde qué modelos fallaron en otro test.
		((Map<?, ?>) ReflectionTestUtils.getField(ia, "cansados")).clear();
	}

	@AfterEach
	void limpiar() {
		jdbc.sql("delete from conversacion").update();
		jdbc.sql("delete from gasto_ia").update();
	}

	@Test
	void elChatUsaHerramientasYDevuelveLasFirmas() throws Exception {
		respuestas.add(bien(pedazo("", parte("text", "Pienso", "thought", true)),
				pedazo("",
						parte("functionCall", Map.of("id", "a1", "name", "listar_ideas", "args", Map.of()), "thoughtSignature",
								"firma"),
						parte("functionCall",
								Map.of("id", "a2", "name", "leer_seccion", "args", Map.of("seccion_id", 999999)))),
				pedazo("STOP", parte("text", "", "thoughtSignature", "otra"))));
		respuestas.add(bien(pedazo("", parte("text", "Hola, ")), pedazo("STOP", parte("text", "¿qué grabamos?"))));

		var r = mvc
			.perform(post("/api/conversaciones").contentType(MediaType.APPLICATION_JSON).content("{\"texto\":\"Hola\"}"))
			.andReturn();
		r.getAsyncResult(20_000);
		String eventos = mvc.perform(asyncDispatch(r)).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
		assertThat(eventos)
			.containsSubsequence("Mirando tus ideas", "\"texto\":\"Hola, \"", "¿qué grabamos?", "\"estado\":\"LISTO\"")
			.doesNotContain("Pienso");

		Pedido primero = pedidos.getFirst();
		assertThat(primero.ruta()).isEqualTo("/v1beta/models/gemini-helium:streamGenerateContent?alt=sse");
		assertThat(primero.clave()).isEqualTo("clave-de-prueba");
		assertThat(primero.cuerpo().path("systemInstruction").toString()).contains("Todavía no cargó ninguna materia.");
		JsonNode funciones = primero.cuerpo().path("tools").get(0).path("functionDeclarations");
		assertThat(funciones.size()).isEqualTo(9);
		for (JsonNode f : funciones) {
			// Google rechaza los parámetros sin campos.
			assertThat(f.has("parameters")).isEqualTo(!f.path("name").asString().startsWith("listar_"));
		}

		JsonNode contenidos = pedidos.get(1).cuerpo().path("contents");
		assertThat(contenidos.size()).isEqualTo(3);
		JsonNode suyo = contenidos.get(1);
		assertThat(suyo.path("role").asString()).isEqualTo("model");
		assertThat(suyo.path("parts").get(1).path("thoughtSignature").asString()).isEqualTo("firma");
		assertThat(suyo.path("parts").get(3).path("thoughtSignature").asString()).isEqualTo("otra");
		JsonNode resultados = contenidos.get(2).path("parts");
		assertThat(contenidos.get(2).path("role").asString()).isEqualTo("user");
		assertThat(resultados.get(0).path("functionResponse").path("id").asString()).isEqualTo("a1");
		assertThat(resultados.get(0).path("functionResponse").path("response").path("result").asString())
			.isEqualTo("Todavía no guardó ideas.");
		assertThat(resultados.get(1).path("functionResponse").path("response").path("error").asString())
			.isEqualTo("No existe esa sección.");

		// El uso queda anotado, pero gratis.
		assertThat(jdbc.sql("select sum(entrada) || ' ' || sum(salida) from gasto_ia").query(String.class).single())
			.isEqualTo("2000 300");
		mvc.perform(get("/api/gasto")).andExpect(jsonPath("$.mes").value(0.0));
		mvc.perform(get("/api/ia"))
			.andExpect(jsonPath("$.empresa").value("Google"))
			.andExpect(jsonPath("$.compartida").value(true));
	}

	@Test
	void pideJsonConLaFormaYSinTopeSiEsGratis() throws Exception {
		jdbc.sql("insert into gasto_ia (uso, modelo, entrada, salida, usd) values ('x', 'x', 0, 0, 9)").update();
		respuestas.add(bien(pedazo("", parte("text", "{\"resumen\":")), pedazo("STOP", parte("text", "\"Apego\"}"))));
		assertThat(ia.pedirJson("resumen", "Resumí", "Texto", ESQUEMA)).isEqualTo("{\"resumen\":\"Apego\"}");
		assertThat(pedidos.getFirst().ruta()).contains("gemini-3.5-flash-lite");
		JsonNode opciones = pedidos.getFirst().cuerpo().path("generationConfig");
		assertThat(opciones.path("responseMimeType").asString()).isEqualTo("application/json");
		assertThat(opciones.path("responseJsonSchema")).isEqualTo(JSON.readTree(ESQUEMA));
	}

	@Test
	void siEsPagoCuentaElGastoYRespetaElTope() throws Exception {
		Gemini pago = new Gemini(presupuesto, JSON, url, "clave", true, Duration.ofMillis(1));
		assertThat(pago.compartida()).isFalse();
		respuestas.add(bien(pedazo("STOP", parte("text", "{}"))));
		pago.pedirJson("resumen", "Resumí", "Texto", ESQUEMA);
		// 600 de entrada, 400 de la caché y 150 de salida.
		assertThat(presupuesto.delMes()).isEqualTo(0.000567);
		jdbc.sql("update gasto_ia set usd = 7.99").update();
		assertThatThrownBy(() -> pago.pedirJson("resumen", "Resumí", "Texto", ESQUEMA)).isInstanceOf(ErrorDefinitivo.class)
			.hasMessageContaining("USD 8,00");
		assertThat(pedidos).hasSize(1);
	}

	@Test
	void siUnModeloEstaSaturadoSigueConOtro() throws Exception {
		Gemini gemini = nuevo();
		respuestas.add(mal(503, "UNAVAILABLE", ""));
		respuestas.add(bien(pedazo("STOP", parte("text", "{}"))));
		respuestas.add(bien(pedazo("STOP", parte("text", "{}"))));
		assertThat(gemini.pedirJson("resumen", "Resumí", "Texto", ESQUEMA)).isEqualTo("{}");
		// Y por un rato arranca por el que anduvo.
		gemini.pedirJson("resumen", "Resumí", "Texto", ESQUEMA);
		assertThat(modelos()).containsExactly("gemini-3.5-flash-lite", "gemini-helium", "gemini-helium");
		assertThat(jdbc.sql("select distinct modelo from gasto_ia").query(String.class).single()).isEqualTo("gemini-helium");
	}

	@Test
	void siEstanTodosSaturadosEsperaYVuelveAProbar() throws Exception {
		respuestas.add(mal(503, "UNAVAILABLE", ""));
		respuestas.add(mal(429, "RESOURCE_EXHAUSTED", ",\"details\":[{\"quotaId\":\"RequestsPerMinute\"}]"));
		respuestas.add(bien(pedazo("STOP", parte("text", "{}"))));
		assertThat(nuevo().pedirJson("resumen", "Resumí", "Texto", ESQUEMA)).isEqualTo("{}");
		assertThat(modelos()).containsExactly("gemini-3.5-flash-lite", "gemini-helium", "gemini-3.5-flash-lite");
	}

	@Test
	void siSeCortaAntesDeEscribirSigueConOtro() throws Exception {
		respuestas.add(bien(pedazo("", parte("text", "Pienso", "thought", true)), CORTE));
		respuestas.add(bien(pedazo("STOP", parte("text", "{}"))));
		assertThat(nuevo().pedirJson("resumen", "Resumí", "Texto", ESQUEMA)).isEqualTo("{}");
		assertThat(modelos()).containsExactly("gemini-3.5-flash-lite", "gemini-helium");
	}

	@Test
	void siSeCortaAMitadDelTextoEmpiezaDeNuevo() throws Exception {
		respuestas.add(bien(pedazo("", parte("text", "El Edi")), CORTE));
		respuestas.add(bien(pedazo("STOP", parte("text", "El Edipo es…"))));
		var r = mvc
			.perform(post("/api/conversaciones").contentType(MediaType.APPLICATION_JSON).content("{\"texto\":\"Hola\"}"))
			.andReturn();
		r.getAsyncResult(20_000);
		assertThat(mvc.perform(asyncDispatch(r)).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8))
			.containsSubsequence("El Edi", "event:corregir", "\"texto\":\"\"", "El Edipo es…",
					"\"contenido\":\"El Edipo es…\"");
	}

	@Test
	void siSiempreSeCortaTerminaAvisando() {
		Respuesta cortada = bien(CORTE);
		falla(4, "saturado", cortada, cortada, cortada, cortada);
	}

	@Test
	void unModeloSinCuotaDelDiaNoFrenaALosDemas() throws Exception {
		respuestas.add(mal(503, "UNAVAILABLE", ""));
		respuestas.add(mal(429, "RESOURCE_EXHAUSTED",
				",\"details\":[{\"quotaId\":\"RequestsPerDay\"},{\"retryDelay\":\"51988s\"}]"));
		respuestas.add(mal(503, "UNAVAILABLE", ""));
		respuestas.add(bien(pedazo("STOP", parte("text", "{}"))));
		assertThat(nuevo().pedirJson("resumen", "Resumí", "Texto", ESQUEMA)).isEqualTo("{}");
		assertThat(modelos()).containsExactly("gemini-3.5-flash-lite", "gemini-helium", "gemini-3.5-flash-lite",
				"gemini-3.5-flash-lite");
	}

	@Test
	void explicaLoQueNoTieneArreglo() {
		Respuesta porDia = mal(429, "RESOURCE_EXHAUSTED", ",\"details\":[{\"quotaId\":\"RequestsPerDay\"}]");
		Respuesta esperar = mal(429, "RESOURCE_EXHAUSTED", ",\"details\":[{\"retryDelay\":\"65.2s\"}]");
		Respuesta saturado = mal(503, "UNAVAILABLE", "");
		falla(2, "límite de uso de Gemini por hoy", porDia, porDia);
		falla(2, "Esperá unos minutos", esperar, esperar);
		falla(1, "rechazó la clave", mal(400, "INVALID_ARGUMENT", ",\"details\":[{\"reason\":\"API_KEY_INVALID\"}]"));
		falla(1, "rechazó la clave", mal(403, "PERMISSION_DENIED", ""));
		falla(8, "saturado", saturado, saturado, saturado, saturado, saturado, saturado, saturado, saturado);
		falla(1, "no quiso leer", bien("{\"promptFeedback\":{\"blockReason\":\"SAFETY\"}}"));
		falla(1, "no quiso leer", bien(pedazo("SAFETY")));
		falla(1, "demasiado largo", bien(pedazo("MAX_TOKENS", parte("text", "{"))));
	}

	@Test
	void unaRespuestaCortadaNoSeDaPorBuena() {
		respuestas.add(bien(pedazo("", parte("text", "{\"resumen\":"))));
		assertThatThrownBy(() -> ia.pedirJson("resumen", "Resumí", "Texto", ESQUEMA)).isInstanceOf(IOException.class);
	}

	@Test
	void sinClaveNoLlama() {
		Gemini sinClave = new Gemini(presupuesto, JSON, url, "", false, Duration.ofMillis(1));
		assertThatThrownBy(() -> sinClave.pedirJson("resumen", "Resumí", "Texto", ESQUEMA))
			.isInstanceOf(ErrorDefinitivo.class)
			.hasMessageContaining("Falta la clave de Gemini");
		assertThat(pedidos).isEmpty();
	}

	/** Sin lo que recuerda de otros tests. */
	private Gemini nuevo() {
		return new Gemini(presupuesto, JSON, url, "clave", false, Duration.ofMillis(1));
	}

	private static List<String> modelos() {
		return pedidos.stream().map((p) -> p.ruta().replaceAll(".*/models/|:.*", "")).toList();
	}

	private void falla(int llamadas, String mensaje, Respuesta... todas) {
		pedidos.clear();
		respuestas.addAll(List.of(todas));
		assertThatThrownBy(() -> nuevo().pedirJson("resumen", "Resumí", "Texto", ESQUEMA))
			.isInstanceOf(ErrorDefinitivo.class)
			.hasMessageContaining(mensaje);
		assertThat(pedidos).hasSize(llamadas);
	}

	private static Respuesta mal(int codigo, String estado, String detalles) {
		return new Respuesta(codigo, "{\"error\":{\"code\":%d,\"message\":\"no\",\"status\":\"%s\"%s}}".formatted(codigo, estado, detalles));
	}

	private static Respuesta bien(String... pedazos) {
		StringBuilder s = new StringBuilder();
		for (String p : pedazos) {
			s.append("data: ").append(p).append("\r\n\r\n");
		}
		return new Respuesta(200, s.toString());
	}

	@SafeVarargs
	private static String pedazo(String fin, Map<String, Object>... partes) {
		var candidato = new java.util.HashMap<String, Object>(Map.of("content", Map.of("role", "model", "parts", partes)));
		if (!fin.isEmpty()) {
			candidato.put("finishReason", fin);
		}
		return JSON.writeValueAsString(Map.of("candidates", List.of(candidato), "usageMetadata",
				Map.of("promptTokenCount", 1000, "cachedContentTokenCount", 400, "candidatesTokenCount", 100,
						"thoughtsTokenCount", 50)));
	}

	private static Map<String, Object> parte(String campo, Object valor) {
		return Map.of(campo, valor);
	}

	private static Map<String, Object> parte(String campo, Object valor, String otro, Object otroValor) {
		return Map.of(campo, valor, otro, otroValor);
	}

}
