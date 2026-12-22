package com.appmalu.edicion;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

import com.appmalu.edicion.RevisionService.Revision;
import com.appmalu.videos.Almacen;
import com.appmalu.videos.EstadoVideo;
import com.appmalu.videos.Video;
import com.appmalu.videos.VideoRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/videos/{id}")
class RevisionController {

	record Correccion(@NotNull @Size(max = 60) String texto) {
	}

	private final RevisionService revisiones;

	private final VideoRepository videos;

	private final Almacen almacen;

	RevisionController(RevisionService revisiones, VideoRepository videos, Almacen almacen) {
		this.revisiones = revisiones;
		this.videos = videos;
		this.almacen = almacen;
	}

	@GetMapping("/revision")
	Revision ver(@PathVariable UUID id) {
		return revisiones.ver(id);
	}

	@PutMapping("/edicion")
	Revision editar(@PathVariable UUID id, @Valid @RequestBody Edicion edicion) {
		return revisiones.editar(id, edicion);
	}

	@PutMapping("/transcripcion/{palabra}")
	Revision corregir(@PathVariable UUID id, @PathVariable int palabra, @Valid @RequestBody Correccion correccion) {
		return revisiones.corregir(id, palabra, correccion.texto());
	}

	@PostMapping("/render")
	@ResponseStatus(HttpStatus.ACCEPTED)
	void armar(@PathVariable UUID id) {
		revisiones.armar(id);
	}

	/** El video final. */
	@GetMapping("/archivo")
	ResponseEntity<Resource> archivo(@PathVariable UUID id) {
		Video video = videos.buscar(id)
			.filter((v) -> v.estado() == EstadoVideo.TERMINADO)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
		Path archivo = almacen.deVideo(video, Almacen.FINAL);
		if (!Files.exists(archivo)) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND);
		}
		return ResponseEntity.ok()
			.contentType(MediaType.parseMediaType("video/mp4"))
			// Si lo vuelve a armar, la dirección es la misma y el contenido no.
			.cacheControl(CacheControl.noCache())
			.header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline()
				.filename(video.titulo() + ".mp4", StandardCharsets.UTF_8)
				.build()
				.toString())
			.body(new FileSystemResource(archivo));
	}

}
