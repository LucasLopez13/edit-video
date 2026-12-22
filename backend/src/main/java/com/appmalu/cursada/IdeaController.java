package com.appmalu.cursada;

import java.util.List;

import com.appmalu.cursada.IdeaRepository.Idea;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/ideas")
class IdeaController {

	record Nueva(@NotBlank @Size(max = 200) String titulo, @Size(max = 2000) String descripcion) {
	}

	record Cambio(@Size(max = 200) @Pattern(regexp = "(?s).*\\S.*") String titulo, @Size(max = 2000) String descripcion,
			@Pattern(regexp = "GUARDADA|GRABADA|DESCARTADA") String estado, @Size(max = 10000) String guion) {
	}

	private final IdeaRepository ideas;

	IdeaController(IdeaRepository ideas) {
		this.ideas = ideas;
	}

	@GetMapping
	List<Idea> listar() {
		return ideas.guardadas();
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	Idea crear(@Valid @RequestBody Nueva n) {
		return buscar(ideas.crear(n.titulo().strip(), n.descripcion() == null ? "" : n.descripcion().strip(), null, null));
	}

	@PatchMapping("/{id}")
	Idea cambiar(@PathVariable long id, @Valid @RequestBody Cambio c) {
		ideas.cambiar(id, c.titulo() == null ? null : c.titulo().strip(),
				c.descripcion() == null ? null : c.descripcion().strip(), c.estado(),
				c.guion() == null ? null : c.guion().strip());
		return buscar(id);
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void borrar(@PathVariable long id) {
		ideas.borrar(id);
	}

	private Idea buscar(long id) {
		return ideas.buscar(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
	}

}
