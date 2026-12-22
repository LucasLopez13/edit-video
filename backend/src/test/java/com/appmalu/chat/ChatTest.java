package com.appmalu.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.CopyOnWriteArrayList;

import com.appmalu.TestcontainersConfiguration;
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
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** De punta a punta, con un servidor local que hace de Anthropic. No es transaccional: se responde en otro hilo. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "appmalu.ia.proveedor=claude")
@AutoConfigureMockMvc
class ChatTest {

	private static final JsonMapper JSON = new JsonMapper();

	private static final Queue<String> respuestas = new ConcurrentLinkedQueue<>();

	private static final List<JsonNode> pedidos = new CopyOnWriteArrayList<>();

	private static volatile int codigo;

	@DynamicPropertySource
	static void anthropic(DynamicPropertyRegistry r) throws IOException {
		HttpServer servidor = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		servidor.createContext("/", (pedido) -> {
			JsonNode recibido = JSON.readTree(pedido.getRequestBody().readAllBytes());
			pedidos.add(recibido);
			byte[] cuerpo = String.valueOf(respuestas.poll()).getBytes(StandardCharsets.UTF_8);
			boolean dePartes = codigo == 200 && recibido.path("stream").asBoolean(false);
			pedido.getResponseHeaders().add("Content-Type", dePartes ? "text/event-stream" : "application/json");
			pedido.sendResponseHeaders(codigo, cuerpo.length);
			pedido.getResponseBody().write(cuerpo);
			pedido.close();
		});
		servidor.start();
		r.add("appmalu.anthropic.url", () -> "http://127.0.0.1:" + servidor.getAddress().getPort());
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	Agente agente;

	@Autowired
	ChatRepository chat;

	@BeforeEach
	void preparar() {
		respuestas.clear();
		pedidos.clear();
		codigo = 200;
	}

	@AfterEach
	void limpiar() {
		jdbc.sql("delete from conversacion").update();
		jdbc.sql("delete from idea_contenido").update();
		jdbc.sql("delete from materia").update();
		jdbc.sql("delete from gasto_ia").update();
		jdbc.sql("delete from termino_glosario where estado = 'SUGERIDO'").update();
	}

	@Test
	void sinMaterialRespondeYLoDejaGuardado() throws Exception {
		respuestas.add(texto("Hola, ", "¿qué grabamos?"));
		String eventos = empezar("Necesito   tres ideas para empezar a publicar contenido de psicología en Instagram");

		assertThat(eventos).containsSubsequence("event:inicio", "\"texto\":\"Hola, \"", "\"texto\":\"¿qué grabamos?\"",
				"event:fin", "\"estado\":\"LISTO\"");
		JsonNode p = pedidos.getFirst();
		assertThat(p.path("model").asString()).isEqualTo("claude-sonnet-5-6");
		assertThat(p.path("output_config").path("effort").asString()).isEqualTo("medium");
		assertThat(p.has("temperature")).isFalse();
		assertThat(p.has("tool_choice")).isFalse();
		assertThat(p.path("tools").size()).isEqualTo(9);
		assertThat(p.path("system").get(0).path("cache_control").path("type").asString()).isEqualTo("ephemeral");
		assertThat(p.path("system").get(1).path("text").asString()).isEqualTo("Todavía no cargó ninguna materia.");

		mvc.perform(get("/api/conversaciones"))
			.andExpect(jsonPath("$[0].titulo").value("Necesito tres ideas para empezar a publicar contenido de…"));
		mvc.perform(get("/api/conversaciones/{id}", ultima()))
			.andExpect(jsonPath("$.mensajes[*].rol", contains("ELLA", "IA")))
			.andExpect(jsonPath("$.mensajes[1].contenido").value("Hola, ¿qué grabamos?"));
		// 1000 de entrada, 1000 leídos de la caché, 1000 guardados ahí y 100 de salida.
		mvc.perform(get("/api/gasto")).andExpect(jsonPath("$.mes").value(0.0056));
	}

	@Test
	void consultaLosApuntesYSoloDejaLasCitasQueLeyo() throws Exception {
		long[] s = cargarApuntes();
		respuestas.add(herramienta("buscar_en_material", Map.of("consulta", "¿qué es el sostén?")));
		respuestas.add(herramienta("leer_seccion", Map.of("seccion_id", s[0])));
		respuestas.add(texto("El holding sostiene [s" + s[0] + "]. Otra cosa [s" + s[1] + ", s999999]."));
		String eventos = empezar("¿Qué es el holding?");
		assertThat(eventos).containsSubsequence("Buscando en tus apuntes", "Leyendo tus apuntes", "event:texto");

		assertThat(pedidos.getFirst().path("system").get(1).path("text").asString()).contains("Evolutiva",
				"Teórico 3 (apunte)");
		// La segunda vuelta devuelve intacto lo que pensó la IA, y le suma el resultado.
		JsonNode mensajes = pedidos.get(1).path("messages");
		assertThat(mensajes.get(1).path("content").get(0).path("signature").asString()).isEqualTo("firma");
		assertThat(mensajes.get(2).path("content").toString()).contains("seccion_id " + s[0], "<apunte>")
			.doesNotContain("seccion_id " + s[1]);
		assertThat(pedidos.get(2).path("messages").get(4).path("content").toString()).contains("sostén del bebé");

		mvc.perform(get("/api/conversaciones/{id}", ultima()))
			.andExpect(jsonPath("$.mensajes[1].contenido").value("El holding sostiene [s" + s[0] + "]. Otra cosa."))
			.andExpect(jsonPath("$.mensajes[1].fuentes", hasSize(1)))
			.andExpect(jsonPath("$.mensajes[1].fuentes[0].material").value("Teórico 3"))
			.andExpect(jsonPath("$.mensajes[1].fuentes[0].pagina").value(4));

		// En el mensaje siguiente puede volver a citar lo que ya había leído.
		respuestas.add(texto("Como te dije [s" + s[0] + "]"));
		seguir(ultima(), "¿Y eso?");
		mvc.perform(get("/api/conversaciones/{id}", ultima())).andExpect(jsonPath("$.mensajes[3].fuentes", hasSize(1)));
	}

	@Test
	void guardaGuionesYSugiereTerminosSinAprobarlos() throws Exception {
		respuestas.add(herramienta("guardar_guion", Map.of("titulo", "El osito", "guion", "¿Tu hijo no suelta el osito?")));
		respuestas.add(herramienta("sugerir_terminos", Map.of("terminos", List.of("Spitz", "freud"))));
		respuestas.add(herramienta("guardar_guion", Map.of("titulo", "x", "guion", "y", "idea_id", 999999)));
		respuestas.add(texto("Listo"));
		empezar("Guardalo");
		mvc.perform(get("/api/ideas"))
			.andExpect(jsonPath("$", hasSize(1)))
			.andExpect(jsonPath("$[0].guion").value("¿Tu hijo no suelta el osito?"));
		mvc.perform(get("/api/glosario/sugeridos")).andExpect(jsonPath("$[*].termino", contains("Spitz")));
		JsonNode error = pedidos.get(3).path("messages").get(6).path("content").get(0);
		assertThat(error.path("is_error").asBoolean()).isTrue();
		assertThat(error.toString()).contains("No existe esa idea");
	}

	@Test
	void siNoParaDeConsultarSeCorta() throws Exception {
		for (int i = 0; i < 12; i++) {
			respuestas.add(herramienta("listar_ideas", Map.of()));
		}
		assertThat(empezar("Hola")).contains("una pregunta más puntual");
		assertThat(pedidos).hasSize(11);
		assertThat(pedidos.getLast().toString()).contains("respondé ahora con lo que tenés");
	}

	@Test
	void siFallaExplicaYSePuedeReintentar() throws Exception {
		codigo = 401;
		respuestas.add("{\"type\":\"error\",\"error\":{\"type\":\"authentication_error\",\"message\":\"no\"}}");
		assertThat(empezar("Hola")).contains("rechazó la clave");
		codigo = 200;
		respuestas.add(texto("Ahora sí"));
		assertThat(terminar(post("/api/conversaciones/{id}/reintentar", ultima()))).contains("Ahora sí");
		mvc.perform(get("/api/conversaciones/{id}", ultima())).andExpect(jsonPath("$.mensajes", hasSize(2)));
		mvc.perform(post("/api/conversaciones/{id}/reintentar", ultima())).andExpect(status().isConflict());
	}

	@Test
	void enElTopeNoGasta() throws Exception {
		jdbc.sql("insert into gasto_ia (uso, modelo, entrada, salida, usd) values ('x', 'x', 0, 0, 7.95)").update();
		assertThat(empezar("Hola")).contains("USD 8,00");
		assertThat(pedidos).isEmpty();
	}

	@Test
	void unaRespuestaALaVezYLasInterrumpidasSeCortan() throws Exception {
		long c = chat.crear("x");
		chat.preguntar(c, "Hola");
		mvc.perform(pregunta(post("/api/conversaciones/{id}/mensajes", c), "¿Y?")).andExpect(status().isConflict());
		chat.cortarPendientes();
		mvc.perform(get("/api/conversaciones/{id}", c))
			.andExpect(jsonPath("$.mensajes", hasSize(2)))
			.andExpect(jsonPath("$.mensajes[1].error", containsString("se interrumpió")));
		mvc.perform(delete("/api/conversaciones/{id}", c)).andExpect(status().isNoContent());
		mvc.perform(get("/api/conversaciones/{id}", c)).andExpect(status().isNotFound());
		mvc.perform(pregunta(post("/api/conversaciones/{id}/mensajes", c), "¿Y?")).andExpect(status().isNotFound());
	}

	@Test
	void unaConversacionLargaSeResume() throws Exception {
		long c = chat.crear("x");
		for (int i = 1; i <= 11; i++) {
			chat.terminar(chat.preguntar(c, "pregunta " + i + "."), "respuesta " + i + ".", List.of());
		}
		respuestas.add(JSON.writeValueAsString(Map.of("id", "m", "type", "message", "role", "assistant", "model",
				"claude-haiku-5-5", "stop_reason", "end_turn", "content",
				List.of(Map.of("type", "text", "text", "{\"resumen\":\"Hablaron de apego.\"}")), "usage",
				Map.of("input_tokens", 10, "output_tokens", 10))));
		agente.resumirSiHaceFalta(c);
		assertThat(pedidos.getFirst().toString()).contains("pregunta 6.").doesNotContain("pregunta 7.");
		agente.resumirSiHaceFalta(c);
		assertThat(pedidos).hasSize(1);

		respuestas.add(texto("Dale"));
		seguir(c, "Sigamos");
		JsonNode p = pedidos.get(1);
		assertThat(p.path("system").get(1).path("text").asString()).endsWith("Hablaron de apego.");
		assertThat(p.path("messages").get(0).toString()).contains("pregunta 7.");
		assertThat(p.path("messages").size()).isEqualTo(11);
	}

	/** Dos secciones: solo la primera habla del sostén. */
	private long[] cargarApuntes() {
		long material = jdbc.sql("""
				with m as (insert into materia (nombre) values ('Evolutiva') returning id)
				insert into material (materia_id, titulo, tipo, estado) select id, 'Teórico 3', 'APUNTE', 'LISTO' from m
				returning id""").query(Long.class).single();
		return new long[] { seccion(material, 0, "Holding", "El holding es el sostén del bebé."),
				seccion(material, 1, "Juego", "El espacio potencial.") };
	}

	private long seccion(long material, int orden, String titulo, String texto) {
		return jdbc.sql("""
				insert into seccion_material (material_id, orden, titulo, pagina, texto) values (:m, :o, :t, 4, :x)
				returning id""")
			.param("m", material)
			.param("o", orden)
			.param("t", titulo)
			.param("x", texto)
			.query(Long.class)
			.single();
	}

	private long ultima() {
		return jdbc.sql("select max(id) from conversacion").query(Long.class).single();
	}

	private String empezar(String texto) throws Exception {
		return terminar(pregunta(post("/api/conversaciones"), texto));
	}

	private String seguir(long c, String texto) throws Exception {
		return terminar(pregunta(post("/api/conversaciones/{id}/mensajes", c), texto));
	}

	private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder pregunta(
			org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder a, String texto) {
		return a.contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(Map.of("texto", texto)));
	}

	private String terminar(org.springframework.test.web.servlet.RequestBuilder pedido) throws Exception {
		var r = mvc.perform(pedido).andExpect(request().asyncStarted()).andReturn();
		r.getAsyncResult(20_000);
		return mvc.perform(asyncDispatch(r)).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
	}

	private static String texto(String... pedazos) {
		StringBuilder s = new StringBuilder(evento("content_block_start",
				Map.of("index", 0, "content_block", Map.of("type", "text", "text", ""))));
		for (String p : pedazos) {
			s.append(evento("content_block_delta", Map.of("index", 0, "delta", Map.of("type", "text_delta", "text", p))));
		}
		return mensaje(s + evento("content_block_stop", Map.of("index", 0)), "end_turn");
	}

	private static String herramienta(String nombre, Map<String, Object> datos) {
		return mensaje(evento("content_block_start",
				Map.of("index", 0, "content_block", Map.of("type", "thinking", "thinking", "", "signature", "")))
				+ evento("content_block_delta",
						Map.of("index", 0, "delta", Map.of("type", "signature_delta", "signature", "firma")))
				+ evento("content_block_stop", Map.of("index", 0))
				+ evento("content_block_start",
						Map.of("index", 1, "content_block",
								Map.of("type", "tool_use", "id", "toolu_" + System.nanoTime(), "name", nombre, "input", Map.of())))
				+ evento("content_block_delta",
						Map.of("index", 1, "delta",
								Map.of("type", "input_json_delta", "partial_json", JSON.writeValueAsString(datos))))
				+ evento("content_block_stop", Map.of("index", 1)), "tool_use");
	}

	private static String mensaje(String bloques, String fin) {
		return evento("message_start",
				Map.of("message",
						Map.of("id", "msg_1", "type", "message", "role", "assistant", "model", "claude-sonnet-5-6", "content",
								List.of(), "usage",
								Map.of("input_tokens", 1000, "cache_read_input_tokens", 1000, "cache_creation_input_tokens", 1000,
										"output_tokens", 1))))
				+ bloques
				+ evento("message_delta", Map.of("delta", Map.of("stop_reason", fin), "usage", Map.of("output_tokens", 100)))
				+ evento("message_stop", Map.of());
	}

	private static String evento(String tipo, Map<String, Object> datos) {
		var todo = new java.util.LinkedHashMap<String, Object>(datos);
		todo.put("type", tipo);
		return "event: " + tipo + "\ndata: " + JSON.writeValueAsString(todo) + "\n\n";
	}

}
