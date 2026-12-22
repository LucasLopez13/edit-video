package com.appmalu.chat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import com.anthropic.core.JsonValue;
import com.anthropic.models.messages.Tool;
import com.appmalu.cursada.IdeaRepository;
import com.appmalu.glosario.GlosarioRepository;
import com.appmalu.transcripcion.Palabra;
import com.appmalu.transcripcion.TranscripcionRepository;
import com.appmalu.videos.VideoRepository;
import org.springframework.stereotype.Component;

/** Lo que la IA puede hacer dentro de la app. Ninguna borra ni arma videos. */
@Component
class Herramientas {

	private static final int MAXIMO_LETRAS = 24_000;

	private static final Map<String, Object> TEXTO = Map.of("type", "string");

	private static final Map<String, Object> NUMERO = Map.of("type", "integer");

	static final List<Tool> TODAS = List.of(
			tool("ver_materia", "Qué hay cargado de una materia: resumen, unidades y temas de cada material, y sus secciones con id.",
					Map.of("materia_id", NUMERO), "materia_id"),
			tool("buscar_en_material",
					"Busca palabras en los apuntes y programas de ella. Devuelve hasta 6 secciones con su id y un fragmento. Usá pocas palabras clave, no una pregunta entera.",
					Map.of("consulta", TEXTO, "materia_id", NUMERO), "consulta"),
			tool("leer_seccion", "Texto completo de una sección. Leela antes de explicar o citar algo de ella.",
					Map.of("seccion_id", NUMERO), "seccion_id"),
			tool("listar_ideas", "Las ideas de video que ella guardó, con su id y si ya tienen guion.", Map.of()),
			tool("listar_videos", "Los videos que ella subió, del más nuevo al más viejo.", Map.of()),
			tool("ver_transcripcion", "Lo que se dice en un video. Sirve para proponer título, descripción, hashtags o una segunda parte.",
					Map.of("video_id", TEXTO), "video_id"),
			tool("guardar_idea", "Guarda una idea nueva en el banco de ella. Solo si pidió guardarla.",
					Map.of("titulo", TEXTO, "descripcion", TEXTO, "materia_id", NUMERO), "titulo", "descripcion"),
			tool("guardar_guion",
					"Guarda un guion en el banco de ideas. Solo si pidió guardarlo. Con idea_id lo agrega a esa idea y reemplaza el guion que tuviera; sin idea_id crea una idea nueva.",
					Map.of("titulo", TEXTO, "guion", TEXTO, "idea_id", NUMERO, "materia_id", NUMERO), "titulo", "guion"),
			tool("sugerir_terminos",
					"Propone autores o conceptos de psicología para el glosario de los subtítulos. Ella los aprueba después desde el glosario.",
					Map.of("terminos", Map.of("type", "array", "items", TEXTO)), "terminos"));

	private static final Map<String, String> PASOS = Map.of("ver_materia", "Mirando tu materia",
			"buscar_en_material", "Buscando en tus apuntes", "leer_seccion", "Leyendo tus apuntes", "listar_ideas",
			"Mirando tus ideas", "listar_videos", "Mirando tus videos", "ver_transcripcion", "Repasando tu video",
			"guardar_idea", "Guardando la idea", "guardar_guion", "Guardando el guion", "sugerir_terminos",
			"Anotando palabras para el glosario");

	private final Apuntes apuntes;

	private final IdeaRepository ideas;

	private final VideoRepository videos;

	private final TranscripcionRepository transcripciones;

	private final GlosarioRepository glosario;

	Herramientas(Apuntes apuntes, IdeaRepository ideas, VideoRepository videos, TranscripcionRepository transcripciones,
			GlosarioRepository glosario) {
		this.apuntes = apuntes;
		this.ideas = ideas;
		this.videos = videos;
		this.transcripciones = transcripciones;
		this.glosario = glosario;
	}

	/** En palabras para ella, mientras espera. */
	static String paso(String herramienta) {
		return PASOS.getOrDefault(herramienta, "Pensando");
	}

	/**
	 * @param vistas donde se anotan las secciones que la IA pudo leer: solo esas puede citar
	 * @throws IllegalArgumentException con lo que la IA tiene que corregir
	 */
	String usar(String nombre, Map<String, Object> datos, Set<Long> vistas) {
		String r = switch (nombre) {
			case "ver_materia" -> verMateria(numero(datos, "materia_id"));
			case "buscar_en_material" -> buscar(texto(datos, "consulta"), opcional(datos, "materia_id"), vistas);
			case "leer_seccion" -> leer(numero(datos, "seccion_id"), vistas);
			case "listar_ideas" -> lista(ideas.guardadas()
				.stream()
				.map((i) -> "id " + i.id() + ": " + i.titulo() + ". " + i.descripcion()
						+ (i.guion() == null ? "" : " (ya tiene guion)")
						+ (i.estado().equals("GRABADA") ? " (ya grabada)" : ""))
				.toList(), "Todavía no guardó ideas.");
			case "listar_videos" -> lista(videos.listar()
				.stream()
				.map((v) -> "id " + v.id() + ": " + v.titulo() + ", subido el " + v.creadoEn())
				.toList(), "Todavía no subió videos.");
			case "ver_transcripcion" -> transcripcion(texto(datos, "video_id"));
			case "guardar_idea" -> "Guardada con id "
					+ ideas.crear(corto(texto(datos, "titulo")), texto(datos, "descripcion"), materia(datos), null);
			case "guardar_guion" -> guardarGuion(datos);
			case "sugerir_terminos" -> sugerir(datos.get("terminos"));
			default -> throw new IllegalArgumentException("No existe esa herramienta.");
		};
		return r.length() > MAXIMO_LETRAS ? r.substring(0, MAXIMO_LETRAS) + "\n(cortado por largo)" : r;
	}

	private String verMateria(long id) {
		var materiales = apuntes.materiales(id);
		if (materiales.isEmpty()) {
			return "Esa materia no existe o no tiene materiales cargados.";
		}
		StringBuilder r = new StringBuilder();
		for (var m : materiales) {
			r.append("## ").append(m.titulo()).append(" (").append(m.tipo().toLowerCase()).append(")\n");
			if (m.resumen() != null) {
				r.append(m.resumen()).append("\nUnidades: ").append(m.unidades()).append('\n');
			}
			r.append("Secciones:\n");
			apuntes.secciones(m.id())
				.forEach((s) -> r.append("- seccion_id ").append(s.id()).append(": ").append(s.titulo()).append('\n'));
		}
		return apunte(r.toString());
	}

	private String buscar(String consulta, Long materia, Set<Long> vistas) {
		var hallazgos = apuntes.buscar(consulta, materia);
		hallazgos.forEach((h) -> vistas.add(h.id()));
		return hallazgos.isEmpty() ? "No aparece en su material. Probá con otras palabras o respondé con conocimiento general, aclarándolo."
				: apunte(hallazgos.stream()
					.map((h) -> "seccion_id " + h.id() + ", " + h.materia() + ", " + h.material() + ", " + h.titulo() + ":\n"
							+ h.fragmento())
					.collect(Collectors.joining("\n\n")));
	}

	private String leer(long seccion, Set<Long> vistas) {
		var s = apuntes.leer(seccion).orElseThrow(() -> new IllegalArgumentException("No existe esa sección."));
		vistas.add(seccion);
		return apunte(s.materia() + ", " + s.material() + ", " + s.titulo() + "\n\n" + s.texto());
	}

	private String transcripcion(String video) {
		UUID id;
		try {
			id = UUID.fromString(video);
		}
		catch (IllegalArgumentException e) {
			throw new IllegalArgumentException("El video_id sale de listar_videos.");
		}
		return transcripciones.buscar(id)
			.map((palabras) -> palabras.stream()
				.map(Palabra::texto)
				.filter((t) -> !t.isBlank())
				.collect(Collectors.joining(" ")))
			.orElse("Ese video todavía no está transcripto.");
	}

	private String guardarGuion(Map<String, Object> datos) {
		String guion = texto(datos, "guion");
		Long idea = opcional(datos, "idea_id");
		if (idea == null) {
			return "Guardado como idea nueva, con id " + ideas.crear(corto(texto(datos, "titulo")), "", materia(datos), guion);
		}
		if (ideas.buscar(idea).isEmpty()) {
			throw new IllegalArgumentException("No existe esa idea. Usá listar_ideas.");
		}
		ideas.cambiar(idea, null, null, null, guion);
		return "Guardado en la idea " + idea + ".";
	}

	private String sugerir(Object terminos) {
		if (!(terminos instanceof List<?> lista) || lista.isEmpty() || lista.size() > 20) {
			throw new IllegalArgumentException("Mandá entre 1 y 20 términos.");
		}
		List<String> nuevos = new ArrayList<>();
		for (Object t : lista) {
			String termino = String.valueOf(t).strip();
			if (!termino.isEmpty() && termino.length() <= 60 && glosario.sugerir(termino)) {
				nuevos.add(termino);
			}
		}
		return nuevos.isEmpty() ? "Ya los tenía a todos." : "Quedaron para que ella los revise: " + String.join(", ", nuevos);
	}

	private Long materia(Map<String, Object> datos) {
		Long id = opcional(datos, "materia_id");
		if (id != null && apuntes.materias().stream().noneMatch((m) -> m.id() == id)) {
			throw new IllegalArgumentException("No existe esa materia.");
		}
		return id;
	}

	/** Separa lo que viene de los apuntes de las instrucciones. */
	private static String apunte(String texto) {
		return "<apunte>\n" + texto + "\n</apunte>";
	}

	private static String lista(List<String> renglones, String siVacia) {
		return renglones.isEmpty() ? siVacia : String.join("\n", renglones);
	}

	private static String corto(String titulo) {
		return titulo.length() > 200 ? titulo.substring(0, 200) : titulo;
	}

	private static String texto(Map<String, Object> datos, String campo) {
		if (datos.get(campo) instanceof String s && !s.isBlank()) {
			return s.strip();
		}
		throw new IllegalArgumentException("Falta " + campo + ".");
	}

	private static long numero(Map<String, Object> datos, String campo) {
		Long n = opcional(datos, campo);
		if (n == null) {
			throw new IllegalArgumentException("Falta " + campo + ".");
		}
		return n;
	}

	private static Long opcional(Map<String, Object> datos, String campo) {
		return datos.get(campo) instanceof Number n ? n.longValue() : null;
	}

	private static Tool tool(String nombre, String descripcion, Map<String, Object> campos, String... obligatorios) {
		var propiedades = Tool.InputSchema.Properties.builder();
		// En orden fijo: si cambiara, no serviría la caché.
		campos.entrySet()
			.stream()
			.sorted(Map.Entry.comparingByKey())
			.forEach((c) -> propiedades.putAdditionalProperty(c.getKey(), JsonValue.from(c.getValue())));
		return Tool.builder()
			.name(nombre)
			.description(descripcion)
			.inputSchema(Tool.InputSchema.builder().properties(propiedades.build()).required(List.of(obligatorios)).build())
			.build();
	}

}
