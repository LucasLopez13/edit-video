package com.appmalu.glosario;

import java.util.List;

import com.appmalu.glosario.GlosarioRepository.Termino;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/glosario")
class GlosarioController {

	record Nuevo(@NotBlank @Size(max = 60) String termino) {
	}

	private final GlosarioRepository glosario;

	GlosarioController(GlosarioRepository glosario) {
		this.glosario = glosario;
	}

	@GetMapping
	List<Termino> listar() {
		return glosario.aprobados();
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	Termino agregar(@Valid @RequestBody Nuevo nuevo) {
		return glosario.agregar(nuevo.termino().strip().replaceAll("\\s+", " "))
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT));
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void borrar(@PathVariable long id) {
		glosario.borrar(id);
	}

}
