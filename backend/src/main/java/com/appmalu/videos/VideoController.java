package com.appmalu.videos;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/videos")
class VideoController {

	/**
	 * @param progreso porcentaje de lo que está pasando ahora: la subida o el paso en curso
	 * @param error qué pasó, si está en ERROR
	 * @param editableHasta si está terminado, cuándo se borra el original; null si ya se borró
	 */
	record Resumen(UUID id, String titulo, EstadoVideo estado, Instant creadoEn, Double duracion, Integer progreso,
			String error, Instant editableHasta) {
	}

	record Nombre(@NotBlank @Size(max = 120) String titulo) {
	}

	private final VideoRepository videos;

	private final Almacen almacen;

	private final ApplicationEventPublisher eventos;

	VideoController(VideoRepository videos, Almacen almacen, ApplicationEventPublisher eventos) {
		this.videos = videos;
		this.almacen = almacen;
		this.eventos = eventos;
	}

	@GetMapping
	List<Resumen> listar() throws IOException {
		List<Resumen> lista = new ArrayList<>();
		for (Video v : videos.listar()) {
			lista.add(resumir(v));
		}
		return lista;
	}

	@GetMapping("/{id}")
	Resumen ver(@PathVariable UUID id) throws IOException {
		return resumir(buscar(id));
	}

	@PatchMapping("/{id}")
	Resumen renombrar(@PathVariable UUID id, @Valid @RequestBody Nombre nombre) throws IOException {
		videos.renombrar(id, nombre.titulo().strip().replaceAll("\\s+", " "));
		return ver(id);
	}

	/** Versión liviana para el navegador. Spring responde los pedidos por partes (Range). */
	@GetMapping("/{id}/proxy")
	ResponseEntity<Resource> proxy(@PathVariable UUID id) {
		Path archivo = almacen.deVideo(buscar(id), Almacen.PROXY);
		if (!Files.exists(archivo)) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND);
		}
		return ResponseEntity.ok()
			.contentType(MediaType.parseMediaType("video/mp4"))
			.body(new FileSystemResource(archivo));
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void borrar(@PathVariable UUID id) throws IOException {
		if (!videos.borrar(id)) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND);
		}
		eventos.publishEvent(new VideoBorrado(id));
		almacen.borrar(id);
	}

	private Resumen resumir(Video v) throws IOException {
		Integer progreso = v.progreso();
		if (v.estado() == EstadoVideo.SUBIENDO && v.archivo() != null) {
			progreso = (int) (almacen.tamano(v.archivo()) * 100 / v.tamano());
		}
		Instant editableHasta = v.estado() == EstadoVideo.TERMINADO && v.archivo() != null
				? almacen.editableHasta(v).orElse(null) : null;
		return new Resumen(v.id(), v.titulo(), v.estado(), v.creadoEn(), v.duracion(), progreso, v.error(),
				editableHasta);
	}

	private Video buscar(UUID id) {
		return videos.buscar(id)
			.filter((v) -> v.archivo() != null)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
	}

}
