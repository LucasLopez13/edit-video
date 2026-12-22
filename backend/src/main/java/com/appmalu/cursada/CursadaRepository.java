package com.appmalu.cursada;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@Repository
class CursadaRepository {

	/** @param porRevisar ideas que propuso la IA y ella todavía no miró */
	record Materia(long id, String nombre, String periodo, String enfoque, int materiales, int porRevisar) {
	}

	/** @param unidades, ideas y terminos: cuántos encontró la IA, o null si todavía no lo leyó */
	record Material(long id, long materiaId, String titulo, String tipo, Integer paginas, String estado, String error,
			Instant creadoEn, Integer unidades, Integer ideas, Integer terminos) {
	}

	/** Un material que hay que leer. */
	record Pendiente(long id, String materia, String titulo, String tipo, int intentos) {
	}

	record Parte(String titulo, Integer pagina) {
	}

	private static final String MATERIAL = """
			select id, materia_id, titulo, tipo, paginas, estado, error, creado_en,
			       jsonb_array_length(lectura -> 'unidades') as unidades, jsonb_array_length(lectura -> 'ideas') as ideas,
			       jsonb_array_length(lectura -> 'terminos') as terminos
			from material""";

	private static final String MATERIA = """
			select id, nombre, periodo, enfoque,
			       (select count(*) from material where materia_id = materia.id) as materiales,
			       (select count(*) from idea_contenido
			        where materia_id = materia.id and estado = 'SUGERIDA') as por_revisar
			from materia""";

	private final JdbcClient jdbc;

	private final JsonMapper json;

	CursadaRepository(JdbcClient jdbc, JsonMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	List<Materia> materias() {
		return jdbc.sql(MATERIA + " order by creado_en desc, id desc").query(Materia.class).list();
	}

	Optional<Materia> materia(long id) {
		return jdbc.sql(MATERIA + " where id = :id").param("id", id).query(Materia.class).optional();
	}

	long crearMateria(String nombre, String periodo, String enfoque) {
		return jdbc.sql("insert into materia (nombre, periodo, enfoque) values (:n, :p, :e) returning id")
			.param("n", nombre)
			.param("p", periodo)
			.param("e", enfoque)
			.query(Long.class)
			.single();
	}

	boolean cambiarMateria(long id, String nombre, String periodo, String enfoque) {
		return jdbc.sql("update materia set nombre = :n, periodo = :p, enfoque = :e where id = :id")
			.param("n", nombre)
			.param("p", periodo)
			.param("e", enfoque)
			.param("id", id)
			.update() == 1;
	}

	@Transactional
	boolean borrarMateria(long id) {
		jdbc.sql("select id from material where materia_id = :id").param("id", id).query(Long.class).list()
			.forEach(this::borrarSugerencias);
		return jdbc.sql("delete from materia where id = :id").param("id", id).update() == 1;
	}

	List<Material> materiales(long materiaId) {
		return jdbc.sql(MATERIAL + " where materia_id = :id order by creado_en desc, id desc")
			.param("id", materiaId)
			.query(Material.class)
			.list();
	}

	Optional<Material> material(long id) {
		return jdbc.sql(MATERIAL + " where id = :id").param("id", id).query(Material.class).optional();
	}

	@Transactional
	long crearMaterial(long materiaId, String titulo, String tipo, Integer paginas, List<Seccion> secciones) {
		long id = jdbc.sql("""
				insert into material (materia_id, titulo, tipo, paginas) values (:m, :titulo, :tipo, :p) returning id""")
			.param("m", materiaId)
			.param("titulo", titulo)
			.param("tipo", tipo)
			.param("p", paginas)
			.query(Long.class)
			.single();
		int orden = 0;
		for (Seccion s : secciones) {
			jdbc.sql("""
					insert into seccion_material (material_id, orden, titulo, pagina, texto)
					values (:id, :orden, :titulo, :pagina, :texto)""")
				.param("id", id)
				.param("orden", orden++)
				.param("titulo", s.titulo())
				.param("pagina", s.pagina())
				.param("texto", s.texto())
				.update();
		}
		return id;
	}

	@Transactional
	boolean borrarMaterial(long id) {
		borrarSugerencias(id);
		return jdbc.sql("delete from material where id = :id").param("id", id).update() == 1;
	}

	/** Lo que ella ya guardó o aprobó queda. */
	private void borrarSugerencias(long materialId) {
		jdbc.sql("delete from idea_contenido where material_id = :id and estado in ('SUGERIDA', 'DESCARTADA')")
			.param("id", materialId)
			.update();
		jdbc.sql("delete from termino_glosario where material_id = :id and estado = 'SUGERIDO'")
			.param("id", materialId)
			.update();
	}

	List<Seccion> secciones(long materialId) {
		return jdbc.sql("select titulo, pagina, texto from seccion_material where material_id = :id order by orden")
			.param("id", materialId)
			.query(Seccion.class)
			.list();
	}

	List<Parte> partes(long materialId) {
		return jdbc.sql("select titulo, pagina from seccion_material where material_id = :id order by orden")
			.param("id", materialId)
			.query(Parte.class)
			.list();
	}

	Optional<Lectura> lectura(long materialId) {
		return jdbc.sql("select lectura::text from material where id = :id and lectura is not null")
			.param("id", materialId)
			.query(String.class)
			.optional()
			.map((t) -> json.readValue(t, Lectura.class));
	}

	/** Toma el más viejo que falte leer. */
	Optional<Pendiente> tomar() {
		return jdbc.sql("""
				update material m set estado = 'LEYENDO', intentos = intentos + 1, error = null from materia
				where materia.id = m.materia_id and m.id = (
				    select id from material where estado = 'PENDIENTE' and disponible_desde <= now()
				    order by id limit 1 for update skip locked)
				returning m.id, materia.nombre as materia, m.titulo, m.tipo, m.intentos""")
			.query(Pendiente.class)
			.optional();
	}

	/** Los que quedaron a medias porque la app se cerró. */
	int retomar() {
		return jdbc.sql("update material set estado = 'PENDIENTE' where estado = 'LEYENDO'").update();
	}

	void posponer(long id, Duration espera) {
		jdbc.sql("""
				update material set estado = 'PENDIENTE', disponible_desde = now() + :s * interval '1 second'
				where id = :id""").param("s", espera.toSeconds()).param("id", id).update();
	}

	void fallar(long id, String error) {
		jdbc.sql("update material set estado = 'ERROR', error = :e where id = :id")
			.param("e", error)
			.param("id", id)
			.update();
	}

	boolean reintentar(long id) {
		return jdbc.sql("""
				update material set estado = 'PENDIENTE', intentos = 0, error = null, disponible_desde = now()
				where id = :id and estado = 'ERROR'""").param("id", id).update() == 1;
	}

	/** Guarda lo leído, con sus ideas y términos como sugerencias. No hace nada si el material se borró. */
	@Transactional
	void terminar(long id, Lectura lectura) {
		int hechos = jdbc.sql("update material set estado = 'LISTO', lectura = :l::jsonb where id = :id")
			.param("l", json.writeValueAsString(lectura))
			.param("id", id)
			.update();
		if (hechos == 0) {
			return;
		}
		borrarSugerencias(id);
		for (Lectura.Idea i : lectura.ideas()) {
			jdbc.sql("""
					insert into idea_contenido (materia_id, material_id, titulo, angulo, descripcion, unidad, estado)
					select materia_id, id, :titulo, :angulo, :descripcion, :unidad, 'SUGERIDA' from material where id = :id""")
				.param("titulo", i.titulo().strip())
				.param("angulo", i.angulo())
				.param("descripcion", i.descripcion().strip())
				.param("unidad", i.unidad().strip())
				.param("id", id)
				.update();
		}
		for (Lectura.Termino t : lectura.terminos()) {
			// Si ya está aprobado o ella lo rechazó, no se vuelve a preguntar.
			jdbc.sql("""
					insert into termino_glosario (termino, categoria, estado, material_id) values (:t, :c, 'SUGERIDO', :id)
					on conflict (lower(termino)) do nothing""")
				.param("t", t.termino())
				.param("c", t.categoria())
				.param("id", id)
				.update();
		}
	}

}
