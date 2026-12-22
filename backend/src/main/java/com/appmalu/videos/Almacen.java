package com.appmalu.videos;

import java.io.IOException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.FileSystemUtils;

/** Archivos de los videos en disco: una carpeta por video dentro de la carpeta de datos. */
@Component
public class Almacen {

	/** Versión liviana para verla en el navegador. */
	public static final String PROXY = "proxy.mp4";

	/** Audio para transcribir. */
	public static final String AUDIO = "audio.flac";

	/** El video terminado. */
	public static final String FINAL = "final.mp4";

	/** Queda en la carpeta de un video borrado cuando Windows no dejó borrar todo. */
	private static final String BORRADO = "borrado.txt";

	/** Lo que se guarda el original después de terminado, por si quiere cambiar algo. */
	private static final Duration GUARDA = Duration.ofDays(7);

	private final Path raiz;

	Almacen(@Value("${appmalu.datos}") Path raiz) throws IOException {
		this.raiz = raiz.toAbsolutePath().normalize();
		Files.createDirectories(this.raiz);
	}

	/** Ruta relativa para guardar en la base. */
	public String rutaOriginal(UUID id, String extension) {
		return "videos/" + id + "/original." + extension;
	}

	public Path resolver(String archivo) {
		return raiz.resolve(archivo);
	}

	/** Un archivo de trabajo, al lado del original. */
	public Path deVideo(Video video, String nombre) {
		return resolver(video.archivo()).resolveSibling(nombre);
	}

	/** Bytes en disco; 0 si todavía no existe. */
	public long tamano(String archivo) throws IOException {
		try {
			return Files.size(resolver(archivo));
		}
		catch (NoSuchFileException e) {
			return 0;
		}
	}

	public Optional<Instant> ultimoCambio(String archivo) throws IOException {
		try {
			return Optional.of(Files.getLastModifiedTime(resolver(archivo)).toInstant());
		}
		catch (NoSuchFileException e) {
			return Optional.empty();
		}
	}

	/** De un video terminado, cuándo se borra su original. Vacío si ya se borró. */
	public Optional<Instant> editableHasta(Video video) throws IOException {
		if (!Files.exists(resolver(video.archivo()))) {
			return Optional.empty();
		}
		try {
			return Optional.of(Files.getLastModifiedTime(deVideo(video, FINAL)).toInstant().plus(GUARDA));
		}
		catch (NoSuchFileException e) {
			return Optional.empty();
		}
	}

	/** Deja solo el video final. */
	void borrarOriginal(Video video) throws IOException {
		Files.deleteIfExists(deVideo(video, PROXY));
		Files.deleteIfExists(deVideo(video, AUDIO));
		Files.deleteIfExists(resolver(video.archivo()));
	}

	public long espacioLibre() throws IOException {
		return Files.getFileStore(raiz).getUsableSpace();
	}

	/** Lo que quedó a medias si la app se cerró de golpe. */
	public void borrarTemporales(Path carpeta) throws IOException {
		try (DirectoryStream<Path> viejos = Files.newDirectoryStream(carpeta, "tmp-*")) {
			for (Path v : viejos) {
				try {
					Files.deleteIfExists(v);
				}
				catch (IOException e) {
					// Lo tiene abierto un ffmpeg anterior: se borra en la próxima.
				}
			}
		}
	}

	/** Si alguien lo está mirando, Windows no deja: la carpeta queda marcada para {@link #borrarPendientes()}. */
	public void borrar(UUID id) throws IOException {
		Path carpeta = raiz.resolve("videos").resolve(id.toString());
		try {
			FileSystemUtils.deleteRecursively(carpeta);
		}
		catch (IOException e) {
			Files.writeString(carpeta.resolve(BORRADO), "");
		}
	}

	/** Solo las carpetas marcadas: una que no figura en la base puede ser de otra cosa. */
	void borrarPendientes() throws IOException {
		Path videos = raiz.resolve("videos");
		if (!Files.isDirectory(videos)) {
			return;
		}
		try (DirectoryStream<Path> carpetas = Files.newDirectoryStream(videos,
				(c) -> Files.exists(c.resolve(BORRADO)))) {
			for (Path c : carpetas) {
				borrar(UUID.fromString(c.getFileName().toString()));
			}
		}
	}

}
