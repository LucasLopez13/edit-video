package com.appmalu.cola;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
class ColaController {

	private final Cola cola;

	ColaController(Cola cola) {
		this.cola = cola;
	}

	@PostMapping("/api/videos/{id}/reintentar")
	@ResponseStatus(HttpStatus.ACCEPTED)
	void reintentar(@PathVariable UUID id) {
		if (!cola.reintentar(id)) {
			throw new ResponseStatusException(HttpStatus.CONFLICT);
		}
	}

}
