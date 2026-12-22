package com.appmalu.cola;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assumptions.assumeThat;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import com.appmalu.TestcontainersConfiguration;
import com.appmalu.comun.FFmpeg;
import com.appmalu.videos.Almacen;
import com.appmalu.videos.EstadoVideo;
import com.appmalu.videos.Video;
import com.appmalu.videos.VideoRepository;
import com.appmalu.videos.VideoSubido;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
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
import tools.jackson.databind.json.JsonMapper;

/** Los pasos de verdad: FFmpeg real y un Deepgram simulado. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class ProcesamientoTest {

	static final String RESPUESTA = """
			{"results":{"channels":[{"alternatives":[{"words":[
			{"word":"hola","punctuated_word":"Hola,","start":0.1,"end":0.4,"confidence":0.99},
			{"word":"freud","punctuated_word":"Freud.","start":0.5,"end":0.9,"confidence":0.6}]}]}]}}""";

	static HttpServer deepgram;

	static volatile int codigo;

	static volatile String cuerpo;

	static final List<String> pedidos = new ArrayList<>();

	@DynamicPropertySource
	static void simular(DynamicPropertyRegistry r) throws IOException {
		deepgram = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
		deepgram.createContext("/", (e) -> {
			long bytes = e.getRequestBody().readAllBytes().length;
			pedidos.add(URLDecoder.decode(e.getRequestURI().getRawQuery(), StandardCharsets.UTF_8) + " bytes=" + bytes);
			byte[] salida = cuerpo.getBytes(StandardCharsets.UTF_8);
			e.sendResponseHeaders(codigo, salida.length);
			e.getResponseBody().write(salida);
			e.close();
		});
		deepgram.start();
		r.add("appmalu.deepgram.url", () -> "http://127.0.0.1:" + deepgram.getAddress().getPort() + "/v1/listen");
	}

	@AfterAll
	static void apagar() {
		deepgram.stop(0);
	}

	@Autowired
	Cola cola;

	@Autowired
	FFmpeg ffmpeg;

	@Autowired
	VideoRepository videos;

	@Autowired
	Almacen almacen;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	JsonMapper json;

	@Autowired
	MockMvc mvc;

	UUID id;

	@BeforeEach
	void preparar() {
		codigo = 200;
		cuerpo = RESPUESTA;
		pedidos.clear();
	}

	@AfterEach
	void vaciar() throws IOException {
		for (Video v : videos.listar()) {
			almacen.borrar(v.id());
		}
		jdbc.sql("delete from video").update();
	}

	@Test
	void dejaElVideoListoParaRevisar() throws Exception {
		// Horizontal y a 25 cuadros: tiene que salir vertical y a 30.
		subir("mov", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=25:d=2", "-f", "lavfi", "-i", "sine=d=2", "-shortest");
		procesar();

		assertThat(video().estado()).isEqualTo(EstadoVideo.LISTO_PARA_REVISAR);
		assertThat(video().duracion()).isBetween(1.9, 2.1);
		var proxy = json.readTree(ffmpeg.analizar(almacen.deVideo(video(), Almacen.PROXY)));
		var imagen = proxy.path("streams").path(0);
		assertThat(imagen.path("codec_name").asString()).isEqualTo("h264");
		assertThat(imagen.path("width").asInt()).isEqualTo(540);
		assertThat(imagen.path("height").asInt()).isEqualTo(960);
		assertThat(imagen.path("avg_frame_rate").asString()).isEqualTo("30/1");
		var audio = json.readTree(ffmpeg.analizar(almacen.deVideo(video(), Almacen.AUDIO))).path("streams").path(0);
		assertThat(audio.path("sample_rate").asString()).isEqualTo("16000");
		assertThat(audio.path("channels").asInt()).isEqualTo(1);
		try (var archivos = Files.list(almacen.deVideo(video(), "."))) {
			assertThat(archivos.map((a) -> a.getFileName().toString()))
				.containsExactlyInAnyOrder("original.mov", "proxy.mp4", "audio.flac");
		}

		assertThat(pedidos).singleElement().asString()
			.contains("language=es-419", "numerals=true", "mip_opt_out=true", "keyterm=objeto transicional")
			.doesNotEndWith("bytes=0");
		mvc.perform(get("/api/videos/{id}/transcripcion", id))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[1].id").value(1))
			.andExpect(jsonPath("$[1].texto").value("Freud."))
			.andExpect(jsonPath("$[1].inicio").value(0.5))
			.andExpect(jsonPath("$[1].confianza").value(0.6));
		mvc.perform(get("/api/videos/{id}/proxy", id).header("Range", "bytes=0-99"))
			.andExpect(status().isPartialContent())
			.andExpect(header().string("Content-Type", "video/mp4"))
			.andExpect(header().longValue("Content-Length", 100));
	}

	@Test
	void armaElVideoFinalConLosCortesYLasCorrecciones() throws Exception {
		// Dice algo al principio y al final: los 3 segundos del medio se van.
		cuerpo = """
				{"results":{"channels":[{"alternatives":[{"words":[
				{"word":"hola","punctuated_word":"Hola","start":0.5,"end":1.0,"confidence":0.99},
				{"word":"froid","punctuated_word":"Froid.","start":4.0,"end":4.5,"confidence":0.6}]}]}]}}""";
		subir("mp4", "-f", "lavfi", "-i", "testsrc2=s=360x640:r=30:d=6", "-f", "lavfi", "-i", "sine=d=6", "-shortest");
		mvc.perform(post("/api/videos/{id}/render", id)).andExpect(status().isConflict());
		procesar();

		mvc.perform(get("/api/videos/{id}/revision", id))
			.andExpect(jsonPath("$.edicion.ritmo").value("NORMAL"))
			.andExpect(jsonPath("$.tramos.length()").value(2))
			.andExpect(jsonPath("$.tramos[1][0]").value(3.9))
			.andExpect(jsonPath("$.grupos[0].partes[0].texto").value("Hola"));
		corregir(1, " Freud. ").andExpect(status().isOk())
			.andExpect(jsonPath("$.palabras[1].texto").value("Freud."))
			.andExpect(jsonPath("$.palabras[1].inicio").value(4.0))
			.andExpect(jsonPath("$.palabras[1].confianza").value(1.0))
			.andExpect(jsonPath("$.grupos[1].partes[0].texto").value("Freud."));
		corregir(2, "x").andExpect(status().isNotFound());
		editar("MARCADOR", "rojo").andExpect(status().isBadRequest());
		editar("MARCADOR", "#92d8fb").andExpect(status().isOk());

		mvc.perform(get("/api/videos/{id}/archivo", id)).andExpect(status().isNotFound());
		mvc.perform(post("/api/videos/{id}/render", id)).andExpect(status().isAccepted());
		mvc.perform(post("/api/videos/{id}/render", id)).andExpect(status().isConflict());
		editar("CAJA", "#92d8fb").andExpect(status().isConflict());
		procesar();

		assertThat(video().estado()).as(video().error()).isEqualTo(EstadoVideo.TERMINADO);
		Path archivo = almacen.deVideo(video(), Almacen.FINAL);
		var salida = json.readTree(ffmpeg.analizar(archivo)).path("streams");
		// Tramos de 0,4 a 1,2 s y de 3,9 a 4,7 s: 24 cuadros cada uno (con el redondeo, hasta uno más).
		assertThat(salida.path(0).path("nb_frames").asInt()).isBetween(48, 50);
		assertThat(salida.path(0).path("width").asInt()).isEqualTo(1080);
		assertThat(salida.path(0).path("height").asInt()).isEqualTo(1920);
		assertThat(salida.path(1).path("duration").asDouble()).isCloseTo(salida.path(0).path("duration").asDouble(),
				org.assertj.core.data.Offset.offset(0.04));
		try (var archivos = Files.list(archivo.getParent())) {
			assertThat(archivos.map((a) -> a.getFileName().toString())).noneMatch((n) -> n.startsWith("tmp-"));
		}
		mvc.perform(get("/api/videos/{id}/archivo", id))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-cache"));

		// Cambiar algo después de terminado lo devuelve a revisión, y el próximo video hereda el estilo.
		corregir(0, "Buenas").andExpect(status().isOk());
		assertThat(video().estado()).isEqualTo(EstadoVideo.LISTO_PARA_REVISAR);
		subir("mp4", "-f", "lavfi", "-i", "testsrc2=s=360x640:d=5", "-f", "lavfi", "-i", "sine=d=5", "-shortest");
		procesar();
		mvc.perform(get("/api/videos/{id}/revision", id)).andExpect(jsonPath("$.edicion.estilo").value("MARCADOR"));
	}

	@Test
	void ponerStickersEnElVideoFinal() throws Exception {
		// Fondo azul y dos veces el mismo sticker verde: al principio y después del corte.
		cuerpo = """
				{"results":{"channels":[{"alternatives":[{"words":[
				{"word":"hola","punctuated_word":"Hola","start":0.5,"end":1.0,"confidence":0.99},
				{"word":"chau","punctuated_word":"Chau.","start":4.0,"end":4.5,"confidence":0.9}]}]}]}}""";
		subir("mp4", "-f", "lavfi", "-i", "color=blue:s=360x640:r=30:d=6", "-f", "lavfi", "-i", "sine=d=6", "-shortest");
		procesar();
		for (String malo : List.of("no-existe,0.3", "../../x,0.3", "si,9")) {
			String[] m = malo.split(",");
			stickers("[{\"nombre\":\"" + m[0] + "\",\"ini\":0,\"dura\":1,\"x\":0.5,\"y\":0.3,\"tamano\":" + m[1] + "}]")
				.andExpect(status().isBadRequest());
		}
		stickers("""
				[{"nombre":"si","ini":0.4,"dura":0.5,"x":0.5,"y":0.3,"tamano":0.3},
				 {"nombre":"si","ini":4.0,"dura":5,"x":0.2,"y":0.2,"tamano":0.2}]""").andExpect(status().isOk())
			.andExpect(jsonPath("$.edicion.stickers[1].ini").value(4.0));
		mvc.perform(post("/api/videos/{id}/render", id)).andExpect(status().isAccepted());
		procesar();
		assertThat(video().estado()).as(video().error()).isEqualTo(EstadoVideo.TERMINADO);

		// El primero se va a los 0,5 s; el segundo aparece a los 0,9 s, después del corte.
		assertThat(verde(0.35, 540, 576)).as("primero, a la vista").isTrue();
		assertThat(verde(0.6, 540, 576)).as("primero, ya se fue").isFalse();
		assertThat(verde(0.6, 216, 384)).as("segundo, todavía no").isFalse();
		assertThat(verde(1.4, 216, 384)).as("segundo, a la vista").isTrue();
		mvc.perform(get("/api/metricas"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.terminados").value(1))
			.andExpect(jsonPath("$.silencio").value(org.hamcrest.Matchers.closeTo(4.4, 0.15)));

		// El próximo hereda el estilo, pero no los stickers.
		subir("mp4", "-f", "lavfi", "-i", "color=blue:s=360x640:d=5", "-f", "lavfi", "-i", "sine=d=5", "-shortest");
		procesar();
		mvc.perform(get("/api/videos/{id}/revision", id)).andExpect(jsonPath("$.edicion.stickers.length()").value(0));
	}

	private org.springframework.test.web.servlet.ResultActions stickers(String lista) throws Exception {
		return mvc.perform(put("/api/videos/{id}/edicion", id).contentType(MediaType.APPLICATION_JSON)
			.content("{\"ritmo\":\"NORMAL\",\"estilo\":\"COLOR\",\"color\":\"#ffe500\",\"stickers\":" + lista + "}"));
	}

	/** Si alrededor de ese punto el video final es más verde que azul. */
	private boolean verde(double segundo, int x, int y) throws Exception {
		Path carpeta = almacen.deVideo(video(), ".");
		ffmpeg.convertir(List.of("-ss", Double.toString(segundo), "-i", Almacen.FINAL, "-frames:v", "1", "-vf",
				"crop=120:120:" + (x - 60) + ":" + (y - 60) + ",scale=2:2:flags=area,format=rgb24", "-f", "rawvideo",
				"px.rgb"), carpeta, 1, (p) -> {
				});
		byte[] px = Files.readAllBytes(carpeta.resolve("px.rgb"));
		return (px[1] & 0xff) > (px[2] & 0xff);
	}

	@Test
	void siNoSePuedeArmarSigueEnRevisionConElMotivo() throws Exception {
		subir("mp4", "-f", "lavfi", "-i", "testsrc2=s=320x240:d=1", "-f", "lavfi", "-i", "sine=d=1", "-shortest");
		procesar();
		Files.delete(almacen.resolver(video().archivo()));
		mvc.perform(post("/api/videos/{id}/render", id)).andExpect(status().isAccepted());
		procesar();
		assertThat(video().estado()).isEqualTo(EstadoVideo.LISTO_PARA_REVISAR);
		assertThat(video().error()).contains("Ya no está el video original");
	}

	private org.springframework.test.web.servlet.ResultActions corregir(int palabra, String texto) throws Exception {
		return mvc.perform(put("/api/videos/{id}/transcripcion/{p}", id, palabra).contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(java.util.Map.of("texto", texto))));
	}

	private org.springframework.test.web.servlet.ResultActions editar(String estilo, String color) throws Exception {
		return mvc.perform(put("/api/videos/{id}/edicion", id).contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(java.util.Map.of("ritmo", "NORMAL", "estilo", estilo, "color", color))));
	}

	@Test
	void respetaLaRotacionDelCelular() throws Exception {
		// Mitad izquierda roja; girado 90 grados, el rojo queda arriba o abajo y no a un costado.
		subir("mp4", "-f", "lavfi", "-i", "color=red:s=320x360:r=30:d=1[a];color=blue:s=320x360:r=30:d=1[b];[a][b]hstack",
				"-f", "lavfi", "-i", "sine=d=1", "-shortest");
		Path original = almacen.resolver(video().archivo());
		Path girado = original.resolveSibling("girado.mp4");
		ffmpeg.convertir(List.of("-display_rotation", "90", "-i", "original.mp4", "-c", "copy", "girado.mp4"),
				original.getParent(), 1, (p) -> {
				});
		Files.move(girado, original, java.nio.file.StandardCopyOption.REPLACE_EXISTING);
		procesar();
		ffmpeg.convertir(List.of("-i", "proxy.mp4", "-frames:v", "1", "-vf", "scale=2:2:flags=area,format=rgb24", "-f",
				"rawvideo", "px.rgb"), original.getParent(), 1, (p) -> {
				});
		byte[] px = Files.readAllBytes(original.resolveSibling("px.rgb"));
		assertThat(px[0] & 0xff).as("izquierda y derecha iguales").isCloseTo(px[3] & 0xff, within(20));
		assertThat(Math.abs((px[0] & 0xff) - (px[6] & 0xff))).as("arriba y abajo distintos").isGreaterThan(100);
	}

	@Test
	void explicaPorQueNoSirveUnArchivo() throws Exception {
		subir("mp4", "-f", "lavfi", "-i", "testsrc2=s=320x240:d=1");
		procesar();
		assertThat(video().estado()).isEqualTo(EstadoVideo.ERROR);
		assertThat(video().error()).contains("no tiene sonido");

		Files.writeString(almacen.resolver(video().archivo()), "esto no es un video");
		mvc.perform(post("/api/videos/{id}/reintentar", id)).andExpect(status().isAccepted());
		procesar();
		assertThat(video().error()).contains("No se pudo leer el video");
		assertThat(pedidos).isEmpty();
	}

	@Test
	void unaClaveInvalidaLoDiceYAlReintentarNoVuelveAPreparar() throws Exception {
		codigo = 401;
		cuerpo = "{}";
		subir("mp4", "-f", "lavfi", "-i", "testsrc2=s=320x240:d=1", "-f", "lavfi", "-i", "sine=d=1", "-shortest");
		procesar();
		assertThat(video().error()).contains("rechazó la clave");
		assertThat(pedidos).hasSize(1);

		codigo = 200;
		cuerpo = "{\"results\":{\"channels\":[{\"alternatives\":[{\"words\":[]}]}]}}";
		cola.reintentar(id);
		procesar();
		assertThat(video().error()).contains("No se escuchó ninguna voz");
	}

	@Test
	void elGlosarioSePuedeEditar() throws Exception {
		agregar("  Función   simbólica ").andExpect(status().isCreated())
			.andExpect(jsonPath("$.termino").value("Función simbólica"));
		agregar("función simbólica").andExpect(status().isConflict());
		agregar("   ").andExpect(status().isBadRequest());
		mvc.perform(get("/api/glosario")).andExpect(jsonPath("$[*].termino", hasItem("Función simbólica")));
		long termino = jdbc.sql("select id from termino_glosario where termino = 'Función simbólica'")
			.query(Long.class)
			.single();
		mvc.perform(delete("/api/glosario/{id}", termino)).andExpect(status().isNoContent());
		assertThat(jdbc.sql("select count(*) from termino_glosario where id = :id")
			.param("id", termino)
			.query(Long.class)
			.single()).isZero();
	}

	private org.springframework.test.web.servlet.ResultActions agregar(String termino) throws Exception {
		return mvc.perform(post("/api/glosario").contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(java.util.Map.of("termino", termino))));
	}

	private void subir(String extension, String... fuente) throws Exception {
		id = UUID.randomUUID();
		String archivo = almacen.rutaOriginal(id, extension);
		Path destino = almacen.resolver(archivo);
		Files.createDirectories(destino.getParent());
		List<String> argumentos = new ArrayList<>(Arrays.asList(fuente));
		argumentos.addAll(List.of("-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
				destino.getFileName().toString()));
		try {
			ffmpeg.convertir(argumentos, destino.getParent(), 1, (p) -> {
			});
		}
		catch (FFmpeg.NoInstalado e) {
			assumeThat(false).as("FFmpeg instalado").isTrue();
		}
		videos.crear(id, "Prueba", archivo, Files.size(destino));
		videos.ponerEstado(id, EstadoVideo.SUBIDO);
		cola.alSubir(new VideoSubido(id));
	}

	private Video video() {
		return videos.buscar(id).orElseThrow();
	}

	private void procesar() {
		while (cola.procesarSiguiente()) {
			// Hasta vaciar la cola.
		}
	}

	private static org.assertj.core.data.Offset<Integer> within(int margen) {
		return org.assertj.core.data.Offset.offset(margen);
	}

}
