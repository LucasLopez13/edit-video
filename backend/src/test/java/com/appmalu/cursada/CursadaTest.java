package com.appmalu.cursada;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import com.appmalu.TestcontainersConfiguration;
import com.appmalu.glosario.GlosarioRepository;
import com.sun.net.httpserver.HttpServer;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** De punta a punta, con un servidor local que hace de Anthropic. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "appmalu.ia.proveedor=claude")
@AutoConfigureMockMvc
@Transactional
class CursadaTest {

	private static final JsonMapper JSON = new JsonMapper();

	private static final String LECTURA = """
			{"resumen":"Presenta a Winnicott.","unidades":[{"titulo":"Unidad 1","resumen":"El ambiente.","temas":["holding"]}],
			"ideas":[{"titulo":"El osito no es un capricho","angulo":"MITO","descripcion":"Qué es.","unidad":"Unidad 1"},
			{"titulo":"Ser suficientemente buena","angulo":"EXAMEN","descripcion":"Qué quiso decir.","unidad":"Unidad 1"}],
			"terminos":[{"termino":"holding","categoria":"Conceptos"},{"termino":"Lacan","categoria":"Autores"},
			{"termino":"Donald  Winnicott","categoria":"Autores"},{"termino":"Autor Inventado","categoria":"Autores"}]}""";

	private static final String PROGRAMA = """
			Unidad 1: el ambiente
			Donald Winnicott y el holding. Diferencias con Lacan.
			Unidad 2: el juego
			Objeto transicional.""";

	private static HttpServer servidor;

	private static volatile int codigo;

	private static volatile String respuesta;

	private static volatile JsonNode recibido;

	@DynamicPropertySource
	static void anthropic(DynamicPropertyRegistry r) throws IOException {
		servidor = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		servidor.createContext("/", (pedido) -> {
			recibido = JSON.readTree(pedido.getRequestBody().readAllBytes());
			byte[] cuerpo = respuesta.getBytes(StandardCharsets.UTF_8);
			pedido.getResponseHeaders().add("Content-Type", "application/json");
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
	Lecturas lecturas;

	@Autowired
	GlosarioRepository glosario;

	long materia;

	@BeforeEach
	void preparar() throws Exception {
		responder(LECTURA, "end_turn");
		recibido = null;
		materia = id(mvc
			.perform(post("/api/materias").contentType(MediaType.APPLICATION_JSON)
				.content("{\"nombre\":\" Psicoanálisis \",\"periodo\":\"\"}"))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.nombre").value("Psicoanálisis"))
			.andExpect(jsonPath("$.periodo").doesNotExist()));
	}

	@Test
	void leeUnProgramaYDejaIdeasYTerminosParaRevisar() throws Exception {
		long material = pegar(PROGRAMA);
		assertThat(lecturas.leerSiguiente()).isTrue();
		assertThat(lecturas.leerSiguiente()).isFalse();

		assertThat(recibido.path("model").asString()).isEqualTo("claude-haiku-5-5");
		assertThat(recibido.path("output_config").path("format").path("schema").path("required").size()).isEqualTo(4);
		assertThat(recibido.path("output_config").path("effort").asString()).isEqualTo("medium");
		assertThat(recibido.has("temperature")).isFalse();
		assertThat(recibido.toString()).contains("Objeto transicional.");

		mvc.perform(get("/api/materias/{id}", materia))
			.andExpect(jsonPath("$.materiales[0].estado").value("LISTO"))
			.andExpect(jsonPath("$.materiales[0].unidades").value(1))
			.andExpect(jsonPath("$.ideas", hasSize(2)))
			// Sin Lacan, que ya estaba en el glosario, ni el autor que no figura en el material.
			.andExpect(jsonPath("$.terminos[*].termino", contains("holding", "Donald Winnicott")));
		mvc.perform(get("/api/materias")).andExpect(jsonPath("$[0].porRevisar").value(2));
		mvc.perform(get("/api/materiales/{id}", material))
			.andExpect(jsonPath("$.lectura.unidades[0].temas[0]").value("holding"))
			.andExpect(jsonPath("$.secciones[*].titulo", contains("Unidad 1: el ambiente", "Unidad 2: el juego")));
		mvc.perform(get("/api/gasto"))
			.andExpect(jsonPath("$.mes").value(0.0006))
			.andExpect(jsonPath("$.tope").value(8.0));
		assertThat(jdbc.sql("select count(*) from seccion_material where busqueda @@ plainto_tsquery('spanish', 'juegos')")
			.query(Integer.class)
			.single()).isEqualTo(1);
	}

	@Test
	void soloLosTerminosAprobadosSeUsanAlTranscribir() throws Exception {
		pegar(PROGRAMA);
		lecturas.leerSiguiente();
		assertThat(glosario.paraTranscribir()).doesNotContain("holding", "Donald Winnicott");
		mvc.perform(post("/api/glosario/{id}/aprobar", termino("holding"))).andExpect(status().isNoContent());
		mvc.perform(post("/api/glosario/{id}/rechazar", termino("Donald Winnicott"))).andExpect(status().isNoContent());
		assertThat(glosario.paraTranscribir()).contains("holding").doesNotContain("Donald Winnicott");

		// Otro material con lo mismo no vuelve a preguntar.
		pegar(PROGRAMA);
		lecturas.leerSiguiente();
		mvc.perform(get("/api/materias/{id}", materia)).andExpect(jsonPath("$.terminos", hasSize(0)));
	}

	@Test
	void alBorrarLaMateriaQuedaLoQueGuardo() throws Exception {
		pegar(PROGRAMA);
		lecturas.leerSiguiente();
		long idea = jdbc.sql("select min(id) from idea_contenido").query(Long.class).single();
		mvc.perform(patch("/api/ideas/{id}", idea).contentType(MediaType.APPLICATION_JSON)
			.content("{\"estado\":\"GUARDADA\"}")).andExpect(status().isOk());
		mvc.perform(delete("/api/materias/{id}", materia)).andExpect(status().isNoContent());
		mvc.perform(get("/api/ideas"))
			.andExpect(jsonPath("$[*].titulo", contains("El osito no es un capricho")))
			.andExpect(jsonPath("$[0].materia").doesNotExist());
		assertThat(jdbc.sql("select count(*) from idea_contenido").query(Integer.class).single()).isEqualTo(1);
		assertThat(jdbc.sql("select count(*) from termino_glosario where estado = 'SUGERIDO'").query(Integer.class).single())
			.isZero();
	}

	@Test
	void enElTopeNoLlamaALaIa() throws Exception {
		long material = pegar(PROGRAMA);
		jdbc.sql("insert into gasto_ia (uso, modelo, entrada, salida, usd) values ('x', 'x', 0, 0, 7.999)").update();
		lecturas.leerSiguiente();
		assertThat(recibido).isNull();
		mvc.perform(get("/api/materiales/{id}", material))
			.andExpect(jsonPath("$.material.estado").value("ERROR"))
			.andExpect(jsonPath("$.material.error", containsString("USD 8,00")));

		// El mes que viene se puede.
		jdbc.sql("update gasto_ia set creado_en = now() - interval '32 days'").update();
		mvc.perform(post("/api/materiales/{id}/reintentar", material)).andExpect(status().isAccepted());
		lecturas.leerSiguiente();
		mvc.perform(get("/api/materiales/{id}", material)).andExpect(jsonPath("$.material.estado").value("LISTO"));
	}

	@Test
	void unaRespuestaCortadaSeCobraYNoSeUsa() throws Exception {
		responder("{\"resumen\":", "max_tokens");
		long material = pegar(PROGRAMA);
		lecturas.leerSiguiente();
		mvc.perform(get("/api/materiales/{id}", material)).andExpect(jsonPath("$.material.estado").value("ERROR"));
		mvc.perform(get("/api/gasto")).andExpect(jsonPath("$.mes").value(0.0006));
	}

	@Test
	void conLaClaveMalExplicaQueHacer() throws Exception {
		codigo = 401;
		respuesta = "{\"type\":\"error\",\"error\":{\"type\":\"authentication_error\",\"message\":\"invalid x-api-key\"}}";
		long material = pegar(PROGRAMA);
		lecturas.leerSiguiente();
		mvc.perform(get("/api/materiales/{id}", material))
			.andExpect(jsonPath("$.material.error", containsString("rechazó la clave")));
	}

	@Test
	void siSeCortaInternetPruebaDeNuevoMasTarde() throws Exception {
		responder("esto no es json", "end_turn");
		long material = pegar(PROGRAMA);
		for (int i = 0; i < 3; i++) {
			assertThat(lecturas.leerSiguiente()).isTrue();
			assertThat(lecturas.leerSiguiente()).as("espera antes de insistir").isFalse();
			jdbc.sql("update material set disponible_desde = now()").update();
		}
		mvc.perform(get("/api/materiales/{id}", material)).andExpect(jsonPath("$.material.estado").value("ERROR"));
	}

	@Test
	void leeUnPdfConSusPaginasYRechazaElEscaneado() throws Exception {
		String largo = "El juego es la zona intermedia entre lo interno y lo externo. ".repeat(2);
		mvc.perform(multipart("/api/materias/{id}/materiales", materia)
			.file(pdf("Unidad 1 Ambiente", largo, "Unidad 2 Juego", largo))
			.param("tipo", "APUNTE"))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.titulo").value("Teórico 3"))
			.andExpect(jsonPath("$.paginas").value(2));
		long material = jdbc.sql("select max(id) from material").query(Long.class).single();
		mvc.perform(get("/api/materiales/{id}", material)).andExpect(jsonPath("$.secciones[*].pagina", contains(1, 2)));

		mvc.perform(multipart("/api/materias/{id}/materiales", materia).file(pdf("", "", "", "")).param("tipo", "APUNTE"))
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.mensaje", containsString("escaneado")));
		mvc.perform(multipart("/api/materias/{id}/materiales", materia)
			.file(new MockMultipartFile("archivo", "x.pdf", "application/pdf", "nada".getBytes()))
			.param("tipo", "APUNTE")).andExpect(status().isUnprocessableContent());
	}

	@Test
	void divideLosTextosLargosSinPerderNada() {
		String texto = "Módulo I\n" + "uno dos tres cuatro cinco\n".repeat(500) + "Módulo II\nfin " + "palabra ".repeat(3000);
		List<Seccion> partes = Secciones.dividir(List.of(Secciones.limpiar(texto)), false);
		assertThat(partes).extracting(Seccion::titulo).contains("Módulo I (1)", "Módulo I (2)", "Módulo II (1)");
		assertThat(partes).allSatisfy((p) -> assertThat(p.texto().split("\\s+").length).isBetween(1, 1200));
		assertThat(String.join(" ", partes.stream().map(Seccion::texto).toList()).split("\\s+"))
			.isEqualTo(texto.strip().split("\\s+"));
		assertThat(Secciones.dividir(List.of("Una parte importante de la teoría."), false)).extracting(Seccion::titulo)
			.containsExactly("Parte 1");
		assertThat(Secciones.limpiar("psico-\nanálisis\u0000")).isEqualTo("psicoanálisis");
	}

	private static void responder(String texto, String fin) {
		codigo = 200;
		respuesta = JSON.writeValueAsString(Map.of("id", "msg_1", "type", "message", "role", "assistant", "model",
				"claude-haiku-5-5", "stop_reason", fin, "content", List.of(Map.of("type", "text", "text", texto)), "usage",
				Map.of("input_tokens", 1000, "output_tokens", 1000)));
	}

	private long pegar(String texto) throws Exception {
		return id(mvc
			.perform(post("/api/materias/{id}/materiales", materia).contentType(MediaType.APPLICATION_JSON)
				.content(JSON.writeValueAsString(Map.of("titulo", "Programa", "tipo", "PROGRAMA", "texto", texto))))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.estado").value("PENDIENTE")));
	}

	private static long id(org.springframework.test.web.servlet.ResultActions r) throws Exception {
		return JSON.readTree(r.andReturn().getResponse().getContentAsByteArray()).path("id").asLong();
	}

	private long termino(String termino) {
		return jdbc.sql("select id from termino_glosario where termino = :t").param("t", termino).query(Long.class).single();
	}

	/** Dos páginas, cada una con un título y un texto. */
	private static MockMultipartFile pdf(String... textos) throws IOException {
		try (PDDocument doc = new PDDocument(); ByteArrayOutputStream salida = new ByteArrayOutputStream()) {
			for (int i = 0; i < textos.length; i += 2) {
				PDPage pagina = new PDPage();
				doc.addPage(pagina);
				try (PDPageContentStream c = new PDPageContentStream(doc, pagina)) {
					c.beginText();
					c.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 8);
					c.newLineAtOffset(20, 700);
					c.showText(textos[i]);
					c.newLineAtOffset(0, -20);
					c.showText(textos[i + 1]);
					c.endText();
				}
			}
			doc.save(salida);
			return new MockMultipartFile("archivo", "Teórico 3.pdf", "application/pdf", salida.toByteArray());
		}
	}

}
