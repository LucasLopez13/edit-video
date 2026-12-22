package com.appmalu.videos;

import java.io.IOException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/videos")
class VideoController {

	/** @param subido porcentaje recibido; solo mientras está SUBIENDO */
	record Resumen(UUID id, String titulo, EstadoVideo estado, Instant creadoEn, Integer subido) {
	}

	private final VideoRepository videos;

	private final Almacen almacen;

	VideoController(VideoRepository videos, Almacen almacen) {
		this.videos = videos;
		this.almacen = almacen;
	}

	@GetMapping
	List<Resumen> listar() throws IOException {
		List<Resumen> lista = new ArrayList<>();
		for (Video v : videos.listar()) {
			Integer subido = null;
			if (v.estado() == EstadoVideo.SUBIENDO && v.archivo() != null) {
				subido = (int) (almacen.tamano(v.archivo()) * 100 / v.tamano());
			}
			lista.add(new Resumen(v.id(), v.titulo(), v.estado(), v.creadoEn(), subido));
		}
		return lista;
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void borrar(@PathVariable UUID id) throws IOException {
		if (!videos.borrar(id)) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND);
		}
		almacen.borrar(id);
	}

}
