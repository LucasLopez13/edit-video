package com.appmalu.videos;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.FileSystemUtils;

/** Archivos de los videos en disco: una carpeta por video dentro de la carpeta de datos. */
@Component
public class Almacen {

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

	public long espacioLibre() throws IOException {
		return Files.getFileStore(raiz).getUsableSpace();
	}

	public void borrar(UUID id) throws IOException {
		FileSystemUtils.deleteRecursively(raiz.resolve("videos").resolve(id.toString()));
	}

}
