package com.appmalu.transcripcion;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
class TranscripcionController {

	private final TranscripcionRepository transcripciones;

	TranscripcionController(TranscripcionRepository transcripciones) {
		this.transcripciones = transcripciones;
	}

	@GetMapping("/api/videos/{id}/transcripcion")
	List<Palabra> ver(@PathVariable UUID id) {
		return transcripciones.buscar(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
	}

}
