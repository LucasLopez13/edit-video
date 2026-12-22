package com.appmalu.sistema;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import com.appmalu.TestcontainersConfiguration;
import com.appmalu.comun.Energia;
import com.appmalu.videos.Almacen;
import com.appmalu.videos.EstadoVideo;
import com.appmalu.videos.Limpieza;
import com.appmalu.videos.VideoRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledOnOs;
import org.junit.jupiter.api.condition.OS;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.util.FileSystemUtils;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.MountableFile;

/** El pg_dump de los tests es el del contenedor, llamado desde un .cmd: por eso solo corren en Windows. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = { "appmalu.copias.carpeta=target/copias-test",
		"appmalu.copias.pg-dump=target/pg_dump-test.cmd", "appmalu.espacio-minimo=9999TB" })
@AutoConfigureMockMvc
class SistemaTest {

	private static final Path CARPETA = Path.of("target/copias-test");

	private static final Path PG_DUMP = Path.of("target/pg_dump-test.cmd");

	private static final Path ARGUMENTOS = Path.of("target/pg_dump-test.txt");

	@Autowired
	Copias copias;

	@Autowired
	Limpieza limpieza;

	@Autowired
	VideoRepository videos;

	@Autowired
	Almacen almacen;

	@Autowired
	PostgreSQLContainer postgres;

	@Autowired
	MockMvc mvc;

	@BeforeEach
	void vaciar() throws IOException {
		FileSystemUtils.deleteRecursively(CARPETA);
	}

	@Test
	@EnabledOnOs(OS.WINDOWS)
	void laCopiaDelDiaSePuedeRestaurar() throws Exception {
		Files.writeString(PG_DUMP, "@echo %* > \"" + ARGUMENTOS.toAbsolutePath() + "\"\r\n@docker exec "
				+ postgres.getContainerId() + " pg_dump --format=custom --no-owner -U " + postgres.getUsername() + " "
				+ postgres.getDatabaseName() + "\r\n");
		Files.createDirectories(CARPETA);
		for (int dia = 1; dia <= 15; dia++) {
			Files.writeString(CARPETA.resolve("insight-2020-01-%02d.dump".formatted(dia)), "vieja");
		}
		Files.writeString(CARPETA.resolve("otra cosa.txt"), "de ella");

		copias.copiarSiHaceFalta();

		assertThat(copias.fallo()).isFalse();
		Path hoy = CARPETA.resolve("insight-" + LocalDate.now() + ".dump");
		// Quedan 14 copias, contando la nueva, y lo que no es una copia.
		assertThat(archivos()).hasSize(15).contains(hoy.getFileName().toString(), "insight-2020-01-03.dump", "otra cosa.txt")
			.doesNotContain("insight-2020-01-02.dump");
		assertThat(Files.readString(ARGUMENTOS)).contains("--dbname=postgresql://", "--username=")
			.doesNotContain("--password", "loggerLevel");

		postgres.copyFileToContainer(MountableFile.forHostPath(hoy), "/tmp/hoy.dump");
		String usuario = postgres.getUsername();
		postgres.execInContainer("createdb", "-U", usuario, "restaurada");
		// Dos veces: la segunda, como en la vida real, sobre una base que ya tiene las tablas.
		for (int i = 0; i < 2; i++) {
			var r = postgres.execInContainer("pg_restore", "--clean", "--if-exists", "--no-owner", "-U", usuario, "-d",
					"restaurada", "/tmp/hoy.dump");
			assertThat(r.getExitCode()).as(r.getStderr()).isZero();
		}
		assertThat(postgres
			.execInContainer("psql", "-U", usuario, "-d", "restaurada", "-Atc", "select count(*) from termino_glosario")
			.getStdout()
			.strip()).isEqualTo("20");

		// En el mismo día no hace otra.
		Files.writeString(hoy, "sin tocar");
		copias.copiarSiHaceFalta();
		assertThat(hoy).hasContent("sin tocar");
	}

	@Test
	@EnabledOnOs(OS.WINDOWS)
	void siLaCopiaFallaAvisaYNoDejaUnaRota() throws Exception {
		Files.writeString(PG_DUMP, "@echo a medias\r\n@exit /b 1\r\n");
		copias.copiarSiHaceFalta();
		assertThat(archivos()).isEmpty();
		mvc.perform(get("/api/sistema"))
			.andExpect(jsonPath("$.copiaFallo").value(true))
			.andExpect(jsonPath("$.pocoEspacio").value(true));
	}

	@Test
	void aLaSemanaDeTerminadoQuedaSoloElVideoFinal() throws Exception {
		UUID reciente = terminado(6);
		UUID viejo = terminado(8);
		UUID sinTerminar = terminado(8);
		videos.ponerEstado(sinTerminar, EstadoVideo.LISTO_PARA_REVISAR);

		mvc.perform(get("/api/videos/{id}", viejo)).andExpect(jsonPath("$.editableHasta").isNotEmpty());
		limpieza.borrarOriginales();

		assertThat(deVideo(reciente)).hasSize(4);
		assertThat(deVideo(sinTerminar)).hasSize(4);
		assertThat(deVideo(viejo)).containsExactly("final.mp4");
		mvc.perform(get("/api/videos/{id}", reciente)).andExpect(jsonPath("$.editableHasta").isNotEmpty());
		mvc.perform(get("/api/videos/{id}", viejo)).andExpect(jsonPath("$.editableHasta").isEmpty());
		mvc.perform(get("/api/videos/{id}/archivo", viejo)).andExpect(status().isOk());

		// Sin el original no se puede cambiar, y sigue terminado.
		mvc.perform(put("/api/videos/{id}/edicion", viejo).contentType(MediaType.APPLICATION_JSON)
			.content("{\"ritmo\":\"AGIL\",\"estilo\":\"COLOR\",\"color\":\"#ffffff\"}")).andExpect(status().isConflict());
		assertThat(videos.buscar(viejo).orElseThrow().estado()).isEqualTo(EstadoVideo.TERMINADO);

		for (UUID id : List.of(reciente, viejo, sinTerminar)) {
			videos.borrar(id);
			almacen.borrar(id);
		}
	}

	@Test
	@EnabledOnOs(OS.WINDOWS)
	void siLoEstanMirandoSeBorraDespues() throws Exception {
		UUID id = terminado(1);
		UUID otro = terminado(1);
		Path carpeta = almacen.resolver(almacen.rutaOriginal(id, "mov")).getParent();
		// Un RandomAccessFile abierto no deja borrar en Windows, como el video que se está viendo.
		try (var abierto = new RandomAccessFile(carpeta.resolve(Almacen.FINAL).toFile(), "r")) {
			mvc.perform(delete("/api/videos/{id}", id)).andExpect(status().isNoContent());
			mvc.perform(get("/api/videos/{id}", id)).andExpect(status().isNotFound());
			limpieza.borrarPendientes();
			assertThat(carpeta).exists();
		}
		limpieza.borrarPendientes();
		assertThat(carpeta).doesNotExist();
		assertThat(deVideo(otro)).hasSize(4);

		videos.borrar(otro);
		almacen.borrar(otro);
	}

	@Test
	@EnabledOnOs(OS.WINDOWS)
	void windowsAceptaNoSuspenderse() {
		assertThat(Energia.mantenerDespierta()).isTrue();
	}

	private UUID terminado(int dias) throws IOException {
		UUID id = UUID.randomUUID();
		String original = almacen.rutaOriginal(id, "mov");
		videos.crear(id, "Prueba", original, 1);
		videos.ponerEstado(id, EstadoVideo.TERMINADO);
		Path carpeta = almacen.resolver(original).getParent();
		Files.createDirectories(carpeta);
		for (String nombre : List.of("original.mov", Almacen.PROXY, Almacen.AUDIO, Almacen.FINAL)) {
			Files.writeString(carpeta.resolve(nombre), "x");
		}
		Files.setLastModifiedTime(carpeta.resolve(Almacen.FINAL),
				FileTime.from(Instant.now().minus(Duration.ofDays(dias))));
		return id;
	}

	private List<String> deVideo(UUID id) throws IOException {
		return nombres(almacen.resolver(almacen.rutaOriginal(id, "mov")).getParent());
	}

	private static List<String> archivos() throws IOException {
		return nombres(CARPETA);
	}

	private static List<String> nombres(Path carpeta) throws IOException {
		try (Stream<Path> a = Files.list(carpeta)) {
			return a.map((x) -> x.getFileName().toString()).toList();
		}
	}

}
