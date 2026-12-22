package com.appmalu.uploads;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.head;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.SequenceInputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;

import com.appmalu.TestcontainersConfiguration;
import com.appmalu.videos.Almacen;
import com.appmalu.videos.EstadoVideo;
import com.appmalu.videos.VideoRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class SubidaTest {

	@TempDir
	static Path datos;

	@DynamicPropertySource
	static void carpeta(DynamicPropertyRegistry r) {
		r.add("appmalu.datos", () -> datos.toString());
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	SubidaService subidas;

	@Autowired
	VideoRepository videos;

	@Autowired
	Almacen almacen;

	@Autowired
	JdbcClient jdbc;

	@AfterEach
	void vaciar() {
		jdbc.sql("delete from video").update();
	}

	@Test
	void seSubePorPartesYQuedaIgualAlOriginal() throws Exception {
		String url = crear("Transferencia.MOV", "video/quicktime", 10).andExpect(status().isCreated())
			.andReturn().getResponse().getHeader("Location");
		enviar(url, 0, "012345").andExpect(status().isNoContent()).andExpect(header().string("Upload-Offset", "6"));
		mvc.perform(head(url))
			.andExpect(status().isOk())
			.andExpect(header().string("Upload-Offset", "6"))
			.andExpect(header().string("Upload-Length", "10"))
			.andExpect(header().string("Cache-Control", "no-store"));
		mvc.perform(get("/api/videos"))
			.andExpect(jsonPath("$[0].titulo").value("Transferencia"))
			.andExpect(jsonPath("$[0].estado").value("SUBIENDO"))
			.andExpect(jsonPath("$[0].progreso").value(60));

		enviar(url, 6, "6789").andExpect(status().isNoContent()).andExpect(header().string("Upload-Offset", "10"));
		var video = videos.listar().getFirst();
		assertThat(video.estado()).isEqualTo(EstadoVideo.SUBIDO);
		assertThat(almacen.resolver(video.archivo())).hasContent("0123456789").hasFileName("original.mov");
		mvc.perform(head(url)).andExpect(header().string("Upload-Offset", "10"));
	}

	@Test
	void siSeCortaLaConexionGuardaLoQueLlego() throws Exception {
		UUID id = subidas.crear("", "a.mp4", "video/mp4", 10);
		InputStream cortada = new SequenceInputStream(flujo("0123"), new InputStream() {
			@Override
			public int read() throws IOException {
				throw new IOException("conexión cortada");
			}
		});
		assertThatThrownBy(() -> subidas.recibir(id, 0, cortada)).isInstanceOf(IOException.class);
		assertThat(subidas.avance(id).recibido()).isEqualTo(4);
		assertThat(subidas.recibir(id, 4, flujo("456789"))).isEqualTo(10);
		assertThat(almacen.resolver(videos.buscar(id).orElseThrow().archivo())).hasContent("0123456789");
	}

	@Test
	void unaParteQueNoContinuaSeRechazaSinTocarElArchivo() throws Exception {
		UUID id = subidas.crear("", "a.mp4", "video/mp4", 10);
		subidas.recibir(id, 0, flujo("0123"));
		enviar("/api/uploads/" + id, 2, "xx").andExpect(status().isConflict());
		enviar("/api/uploads/" + id, 8, "xx").andExpect(status().isConflict());
		assertThat(subidas.avance(id).recibido()).isEqualTo(4);
	}

	@Test
	void nuncaGuardaMasDeLoAnunciado() throws Exception {
		UUID id = subidas.crear("", "a.mp4", "video/mp4", 4);
		assertThat(subidas.recibir(id, 0, flujo("0123456789"))).isEqualTo(4);
		assertThat(almacen.tamano(videos.buscar(id).orElseThrow().archivo())).isEqualTo(4);
	}

	@Test
	void dosPartesALaVezNoSeMezclan() throws Exception {
		UUID id = subidas.crear("", "a.mp4", "video/mp4", 4);
		var leyendo = new CountDownLatch(1);
		var seguir = new CountDownLatch(1);
		Thread primera = Thread.ofVirtual().start(() -> {
			try {
				subidas.recibir(id, 0, new ByteArrayInputStream("0123".getBytes()) {
					@Override
					public synchronized int read(byte[] b, int off, int len) {
						leyendo.countDown();
						try {
							seguir.await();
						}
						catch (InterruptedException e) {
							throw new IllegalStateException(e);
						}
						return super.read(b, off, len);
					}
				});
			}
			catch (IOException e) {
				throw new IllegalStateException(e);
			}
		});
		leyendo.await();
		try {
			enviar("/api/uploads/" + id, 0, "xxxx").andExpect(status().isLocked());
		}
		finally {
			seguir.countDown();
		}
		primera.join();
		assertThat(almacen.resolver(videos.buscar(id).orElseThrow().archivo())).hasContent("0123");
	}

	@Test
	void siLaAppSeCerroAlFinalLaConsultaCompletaElEstado() throws Exception {
		UUID id = subidas.crear("", "a.mp4", "video/mp4", 4);
		subidas.recibir(id, 0, flujo("0123"));
		jdbc.sql("update video set estado = 'SUBIENDO'").update();
		assertThat(subidas.avance(id).recibido()).isEqualTo(4);
		assertThat(videos.buscar(id).orElseThrow().estado()).isEqualTo(EstadoVideo.SUBIDO);
	}

	@Test
	void rechazaLoQueNoSirve() throws Exception {
		crear("a.mp4", "video/mp4", 2L * 1024 * 1024 * 1024 + 1)
			.andExpect(status().is(HttpStatus.CONTENT_TOO_LARGE.value()));
		crear("a.mp4", "video/mp4", 0).andExpect(status().isBadRequest());
		crear("apunte.pdf", "application/pdf", 10).andExpect(status().isUnsupportedMediaType());
		mvc.perform(head("/api/uploads/" + UUID.randomUUID())).andExpect(status().isNotFound());
		assertThat(videos.listar()).isEmpty();
	}

	@Test
	void elNombreDelArchivoNoPuedeSalirDeSuCarpeta() throws Exception {
		crear("../../../fuera.mp4", "video/mp4", 4).andExpect(status().isCreated());
		var video = videos.listar().getFirst();
		assertThat(video.titulo()).isEqualTo("fuera");
		assertThat(almacen.resolver(video.archivo()).normalize()).startsWithRaw(datos.toAbsolutePath());
	}

	@Test
	void borrarUnVideoBorraSusArchivos() throws Exception {
		UUID id = subidas.crear("", "a.mp4", "video/mp4", 4);
		subidas.recibir(id, 0, flujo("0123"));
		Path archivo = almacen.resolver(videos.buscar(id).orElseThrow().archivo());
		mvc.perform(delete("/api/videos/" + id)).andExpect(status().isNoContent());
		assertThat(archivo.getParent()).doesNotExist();
		mvc.perform(delete("/api/videos/" + id)).andExpect(status().isNotFound());
	}

	@Test
	void limpiaSoloLasSubidasSinMovimientoHace48Horas() throws Exception {
		UUID abandonada = conArchivoDeHace(Duration.ofHours(49));
		UUID reciente = conArchivoDeHace(Duration.ofHours(47));
		UUID sinArchivo = subidas.crear("", "vacia.mp4", "video/mp4", 10);
		jdbc.sql("update video set creado_en = now() - interval '3 days'").update();
		UUID terminada = subidas.crear("", "lista.mp4", "video/mp4", 1);
		subidas.recibir(terminada, 0, flujo("0"));
		Files.setLastModifiedTime(almacen.resolver(videos.buscar(terminada).orElseThrow().archivo()),
				FileTime.from(Instant.now().minus(Duration.ofDays(5))));

		subidas.limpiarAbandonadas();

		assertThat(videos.listar()).extracting("id").containsExactlyInAnyOrder(reciente, terminada);
		assertThat(datos.resolve("videos/" + abandonada)).doesNotExist();
		assertThat(videos.buscar(sinArchivo)).isEmpty();
	}

	private UUID conArchivoDeHace(Duration hace) throws IOException {
		UUID id = subidas.crear("", "a.mp4", "video/mp4", 10);
		subidas.recibir(id, 0, flujo("0123"));
		Files.setLastModifiedTime(almacen.resolver(videos.buscar(id).orElseThrow().archivo()),
				FileTime.from(Instant.now().minus(hace)));
		return id;
	}

	@Test
	void usaElNombreQueLePusoElla() throws Exception {
		mvc.perform(post("/api/uploads").header("Upload-Length", 10)
			.header("Upload-Metadata", "filename " + base64("IMG_1234.MOV") + ",filetype " + base64("video/quicktime")
					+ ",titulo " + base64("  Qué es   el apego ")))
			.andExpect(status().isCreated());
		assertThat(videos.listar().getFirst().titulo()).isEqualTo("Qué es el apego");
	}

	private ResultActions crear(String nombre, String tipo, long tamano) throws Exception {
		return mvc.perform(post("/api/uploads").header("Tus-Resumable", "1.0.0")
			.header("Upload-Length", tamano)
			.header("Upload-Metadata", "filename " + base64(nombre) + ",filetype " + base64(tipo)));
	}

	private ResultActions enviar(String url, long desde, String contenido) throws Exception {
		return mvc.perform(patch(url).header("Tus-Resumable", "1.0.0")
			.header("Upload-Offset", desde)
			.contentType("application/offset+octet-stream")
			.content(contenido.getBytes()));
	}

	private static InputStream flujo(String contenido) {
		return new ByteArrayInputStream(contenido.getBytes());
	}

	private static String base64(String texto) {
		return Base64.getEncoder().encodeToString(texto.getBytes(StandardCharsets.UTF_8));
	}

}
