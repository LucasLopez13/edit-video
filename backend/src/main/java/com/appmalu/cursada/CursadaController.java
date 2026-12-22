package com.appmalu.cursada;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

import com.appmalu.cola.ErrorDefinitivo;
import com.appmalu.cursada.CursadaRepository.Materia;
import com.appmalu.cursada.CursadaRepository.Material;
import com.appmalu.cursada.CursadaRepository.Parte;
import com.appmalu.cursada.IdeaRepository.Idea;
import com.appmalu.glosario.GlosarioRepository;
import com.appmalu.glosario.GlosarioRepository.Termino;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
class CursadaController {

	enum Tipo {
		PROGRAMA, APUNTE, BIBLIOGRAFIA
	}

	record DatosMateria(@NotBlank @Size(max = 100) String nombre, @Size(max = 60) String periodo,
			@Size(max = 200) String enfoque) {
	}

	record TextoPegado(@NotBlank @Size(max = 150) String titulo, @NotNull Tipo tipo, @NotBlank String texto) {
	}

	/** Todo lo que se ve al abrir una materia. */
	record Detalle(Materia materia, List<Material> materiales, List<Idea> ideas, List<Termino> terminos) {
	}

	record DetalleMaterial(Material material, Lectura lectura, List<Parte> secciones) {
	}

	private final CursadaRepository cursada;

	private final IdeaRepository ideas;

	private final GlosarioRepository glosario;

	CursadaController(CursadaRepository cursada, IdeaRepository ideas, GlosarioRepository glosario) {
		this.cursada = cursada;
		this.ideas = ideas;
		this.glosario = glosario;
	}

	@GetMapping("/materias")
	List<Materia> materias() {
		return cursada.materias();
	}

	@PostMapping("/materias")
	@ResponseStatus(HttpStatus.CREATED)
	Materia crear(@Valid @RequestBody DatosMateria d) {
		return materia(cursada.crearMateria(d.nombre().strip(), opcional(d.periodo()), opcional(d.enfoque())));
	}

	@GetMapping("/materias/{id}")
	Detalle ver(@PathVariable long id) {
		return new Detalle(materia(id), cursada.materiales(id), ideas.sugeridas(id), glosario.sugeridos(id));
	}

	@PutMapping("/materias/{id}")
	Materia cambiar(@PathVariable long id, @Valid @RequestBody DatosMateria d) {
		cursada.cambiarMateria(id, d.nombre().strip(), opcional(d.periodo()), opcional(d.enfoque()));
		return materia(id);
	}

	@DeleteMapping("/materias/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void borrar(@PathVariable long id) {
		exigir(cursada.borrarMateria(id), HttpStatus.NOT_FOUND);
	}

	@PostMapping(path = "/materias/{id}/materiales", consumes = MediaType.APPLICATION_JSON_VALUE)
	@ResponseStatus(HttpStatus.CREATED)
	Material pegar(@PathVariable long id, @Valid @RequestBody TextoPegado t) {
		materia(id);
		return guardar(id, t.titulo(), t.tipo(), null, List.of(Secciones.limpiar(t.texto())));
	}

	@PostMapping(path = "/materias/{id}/materiales", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@ResponseStatus(HttpStatus.CREATED)
	Material subir(@PathVariable long id, @RequestParam Tipo tipo, @RequestParam MultipartFile archivo)
			throws IOException {
		materia(id);
		String nombre = archivo.getOriginalFilename() == null ? "" : archivo.getOriginalFilename();
		String titulo = nombre.replaceAll("^.*[/\\\\]", "").replaceAll("(?i)\\.pdf$", "").strip();
		Path temporal = Files.createTempFile("malu-", ".pdf");
		try {
			archivo.transferTo(temporal);
			List<String> paginas = TextoPdf.paginas(temporal.toFile());
			return guardar(id, titulo.isEmpty() ? "PDF sin nombre" : titulo.substring(0, Math.min(150, titulo.length())),
					tipo, paginas.size(), paginas);
		}
		finally {
			Files.deleteIfExists(temporal);
		}
	}

	private Material guardar(long materia, String titulo, Tipo tipo, Integer paginas, List<String> texto) {
		if (texto.stream().mapToLong(String::length).sum() > Lector.LETRAS_MAXIMAS) {
			throw new ErrorDefinitivo("Es demasiado largo para leerlo de una vez. Subilo en partes, por ejemplo por capítulo.");
		}
		List<Seccion> secciones = Secciones.dividir(texto, paginas != null);
		if (secciones.isEmpty()) {
			throw new ErrorDefinitivo("No hay texto para leer.");
		}
		return material(cursada.crearMaterial(materia, titulo.strip(), tipo.name(), paginas, secciones));
	}

	@GetMapping("/materiales/{id}")
	DetalleMaterial verMaterial(@PathVariable long id) {
		return new DetalleMaterial(material(id), cursada.lectura(id).orElse(null), cursada.partes(id));
	}

	@PostMapping("/materiales/{id}/reintentar")
	@ResponseStatus(HttpStatus.ACCEPTED)
	void reintentar(@PathVariable long id) {
		exigir(cursada.reintentar(id), HttpStatus.CONFLICT);
	}

	@DeleteMapping("/materiales/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void borrarMaterial(@PathVariable long id) {
		exigir(cursada.borrarMaterial(id), HttpStatus.NOT_FOUND);
	}

	/** El mensaje se muestra tal cual en la pantalla. */
	@ExceptionHandler
	@ResponseStatus(HttpStatus.UNPROCESSABLE_CONTENT)
	Map<String, String> noSePuede(ErrorDefinitivo e) {
		return Map.of("mensaje", e.getMessage());
	}

	private Materia materia(long id) {
		return cursada.materia(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
	}

	private Material material(long id) {
		return cursada.material(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
	}

	private static void exigir(boolean hecho, HttpStatus siNo) {
		if (!hecho) {
			throw new ResponseStatusException(siNo);
		}
	}

	private static String opcional(String texto) {
		return texto == null || texto.isBlank() ? null : texto.strip();
	}

}
