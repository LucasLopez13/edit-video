package com.appmalu.cursada;

import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class IdeaRepository {

	public record Idea(long id, Long materiaId, String materia, String titulo, String angulo, String descripcion,
			String unidad, String estado, String guion) {
	}

	private static final String IDEA = """
			select i.id, i.materia_id, m.nombre as materia, i.titulo, i.angulo, i.descripcion, i.unidad, i.estado,
			       i.guion
			from idea_contenido i left join materia m on m.id = i.materia_id""";

	private final JdbcClient jdbc;

	IdeaRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** El banco: las que ella guardó, primero las que faltan grabar. */
	public List<Idea> guardadas() {
		return jdbc.sql(IDEA + " where i.estado in ('GUARDADA', 'GRABADA') order by i.estado = 'GRABADA', i.id desc")
			.query(Idea.class)
			.list();
	}

	List<Idea> sugeridas(long materiaId) {
		return jdbc.sql(IDEA + " where i.estado = 'SUGERIDA' and i.materia_id = :m order by i.material_id desc, i.id")
			.param("m", materiaId)
			.query(Idea.class)
			.list();
	}

	public Optional<Idea> buscar(long id) {
		return jdbc.sql(IDEA + " where i.id = :id").param("id", id).query(Idea.class).optional();
	}

	/** @param materiaId y guion pueden ser null */
	public long crear(String titulo, String descripcion, Long materiaId, String guion) {
		return jdbc.sql("""
				insert into idea_contenido (titulo, descripcion, materia_id, guion) values (:t, :d, :m, :g)
				returning id""")
			.param("t", titulo)
			.param("d", descripcion)
			.param("m", materiaId)
			.param("g", guion)
			.query(Long.class)
			.single();
	}

	/** Lo que viene en null queda como estaba. */
	public void cambiar(long id, String titulo, String descripcion, String estado, String guion) {
		jdbc.sql("""
				update idea_contenido set titulo = coalesce(:t::text, titulo),
				    descripcion = coalesce(:d::text, descripcion), estado = coalesce(:e::text, estado),
				    guion = coalesce(:g::text, guion)
				where id = :id""")
			.param("t", titulo)
			.param("d", descripcion)
			.param("e", estado)
			.param("g", guion)
			.param("id", id)
			.update();
	}

	void borrar(long id) {
		jdbc.sql("delete from idea_contenido where id = :id").param("id", id).update();
	}

}
