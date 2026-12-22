package com.appmalu.sistema;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.jdbc.autoconfigure.JdbcConnectionDetails;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Una copia de la base por día, con pg_dump. Conviene que la carpeta se sincronice con la nube.
 * Mira cada una hora, porque la PC puede estar apagada a cualquier hora fija. Los videos no se copian.
 */
@Component
class Copias {

	private static final Logger log = LoggerFactory.getLogger(Copias.class);

	private static final int CUANTAS = 14;

	private static final String NOMBRE = "insight-\\d{4}-\\d{2}-\\d{2}\\.dump";

	private final JdbcConnectionDetails base;

	private final String carpeta;

	private final String pgDump;

	private final Path trabajo;

	private volatile boolean fallo;

	Copias(JdbcConnectionDetails base, @Value("${appmalu.copias.carpeta}") String carpeta,
			@Value("${appmalu.copias.pg-dump}") String pgDump, @Value("${appmalu.datos}") Path datos) {
		this.base = base;
		this.carpeta = carpeta.strip();
		this.pgDump = pgDump;
		this.trabajo = datos.toAbsolutePath().normalize();
	}

	/** Si la última vez no se pudo. */
	boolean fallo() {
		return fallo;
	}

	@Scheduled(initialDelay = 1, fixedDelay = 60, timeUnit = TimeUnit.MINUTES)
	void copiarSiHaceFalta() throws InterruptedException {
		if (carpeta.isEmpty()) {
			return;
		}
		try {
			Path copia = Path.of(carpeta, "insight-" + LocalDate.now() + ".dump");
			if (!Files.exists(copia)) {
				copiar(copia);
				borrarViejas(copia.getParent());
				log.info("Copia de la base guardada en {}", copia);
			}
			fallo = false;
		}
		catch (IOException | RuntimeException e) {
			fallo = true;
			log.error("No se pudo guardar la copia de la base", e);
		}
	}

	private void copiar(Path copia) throws IOException, InterruptedException {
		Files.createDirectories(copia.getParent());
		// Se arma aparte: a la carpeta sincronizada solo llega entera.
		Path temporal = Files.createTempFile(trabajo, "copia-", ".tmp");
		Path errores = Files.createTempFile(trabajo, "copia-", ".tmp");
		Process p = null;
		try {
			ProcessBuilder comando = new ProcessBuilder(pgDump, "--format=custom", "--no-owner", "--no-password",
					"--dbname=" + direccion(), "--username=" + base.getUsername());
			// Por variable de entorno: los argumentos los puede ver cualquier programa.
			comando.environment().put("PGPASSWORD", base.getPassword());
			p = comando.redirectOutput(temporal.toFile()).redirectError(errores.toFile()).start();
			if (!p.waitFor(10, TimeUnit.MINUTES)) {
				throw new IOException("pg_dump tardó demasiado");
			}
			if (p.exitValue() != 0 || !empiezaBien(temporal)) {
				throw new IOException("pg_dump terminó con " + p.exitValue() + ": "
						+ new String(Files.readAllBytes(errores), StandardCharsets.UTF_8).strip());
			}
			Files.move(temporal, copia);
		}
		finally {
			if (p != null && p.isAlive()) {
				p.destroyForcibly().onExit().join();
			}
			Files.deleteIfExists(temporal);
			Files.deleteIfExists(errores);
		}
	}

	/** La misma de la app, sin las opciones propias de Java. */
	private String direccion() {
		return base.getJdbcUrl().replaceFirst("^jdbc:", "").replaceFirst("\\?.*$", "");
	}

	private static boolean empiezaBien(Path archivo) throws IOException {
		try (InputStream in = Files.newInputStream(archivo)) {
			return new String(in.readNBytes(5), StandardCharsets.US_ASCII).equals("PGDMP");
		}
	}

	private static void borrarViejas(Path carpeta) throws IOException {
		List<Path> copias;
		try (Stream<Path> archivos = Files.list(carpeta)) {
			copias = archivos.filter((a) -> a.getFileName().toString().matches(NOMBRE))
				.sorted(Comparator.reverseOrder())
				.toList();
		}
		for (Path vieja : copias.stream().skip(CUANTAS).toList()) {
			Files.deleteIfExists(vieja);
		}
	}

}
