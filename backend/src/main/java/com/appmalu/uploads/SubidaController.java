package com.appmalu.uploads;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

/**
 * Parte del protocolo tus 1.0.0 (https://tus.io) que usa tus-js-client: crear, consultar
 * avance y enviar parte. La librería tus-java-server no tiene versión para Spring Boot 4.
 */
@RestController
@RequestMapping("/api/uploads")
class SubidaController {

	private static final String VERSION = "Tus-Resumable";

	private final SubidaService subidas;

	SubidaController(SubidaService subidas) {
		this.subidas = subidas;
	}

	@PostMapping
	ResponseEntity<Void> crear(@RequestHeader("Upload-Length") long tamano,
			@RequestHeader(name = "Upload-Metadata", defaultValue = "") String metadatos) throws IOException {
		Map<String, String> datos = leerMetadatos(metadatos);
		UUID id = subidas.crear(datos.getOrDefault("titulo", ""), datos.getOrDefault("filename", ""),
				datos.getOrDefault("filetype", ""), tamano);
		return ResponseEntity.created(URI.create("/api/uploads/" + id)).header(VERSION, "1.0.0").build();
	}

	@RequestMapping(path = "/{id}", method = RequestMethod.HEAD)
	ResponseEntity<Void> avance(@PathVariable UUID id) throws IOException {
		var avance = subidas.avance(id);
		return ResponseEntity.ok()
			.header(VERSION, "1.0.0")
			.header("Upload-Offset", Long.toString(avance.recibido()))
			.header("Upload-Length", Long.toString(avance.total()))
			.header("Cache-Control", "no-store")
			.build();
	}

	@PatchMapping(path = "/{id}", consumes = "application/offset+octet-stream")
	ResponseEntity<Void> recibir(@PathVariable UUID id, @RequestHeader("Upload-Offset") long desde,
			HttpServletRequest pedido) throws IOException {
		long recibido = subidas.recibir(id, desde, pedido.getInputStream());
		return ResponseEntity.noContent()
			.header(VERSION, "1.0.0")
			.header("Upload-Offset", Long.toString(recibido))
			.build();
	}

	@ExceptionHandler
	ResponseEntity<String> error(SubidaException e) {
		return ResponseEntity.status(e.estado())
			.header(VERSION, "1.0.0")
			.contentType(new MediaType(MediaType.TEXT_PLAIN, StandardCharsets.UTF_8))
			.body(e.getMessage());
	}

	/** Formato: "clave valorEnBase64,clave valorEnBase64". */
	private static Map<String, String> leerMetadatos(String cabecera) {
		Map<String, String> datos = new HashMap<>();
		try {
			for (String par : cabecera.split(",")) {
				String[] partes = par.strip().split(" ", 2);
				if (partes.length == 2) {
					datos.put(partes[0], new String(Base64.getDecoder().decode(partes[1]), StandardCharsets.UTF_8));
				}
			}
		}
		catch (IllegalArgumentException e) {
			throw new SubidaException(HttpStatus.BAD_REQUEST, "No se pudo leer el nombre del archivo.");
		}
		return datos;
	}

}
