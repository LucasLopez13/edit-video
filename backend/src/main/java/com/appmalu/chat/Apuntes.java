package com.appmalu.chat;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import com.appmalu.chat.ChatRepository.Fuente;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Lo que el chat puede consultar de la cursada. Solo lectura. */
@Repository
class Apuntes {

	record Materia(long id, String nombre, String enfoque, String materiales) {
	}

	/** @param unidades JSON con títulos, resúmenes y temas, o null si no se leyó */
	record Material(long id, String titulo, String tipo, String resumen, String unidades) {
	}

	record Titulo(long id, String titulo) {
	}

	record Hallazgo(long id, String materia, String material, String titulo, String fragmento) {
	}

	record Texto(String materia, String material, String titulo, String texto) {
	}

	private final JdbcClient jdbc;

	Apuntes(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	List<Materia> materias() {
		return jdbc.sql("""
				select m.id, m.nombre, m.enfoque,
				       string_agg(a.titulo || ' (' || lower(a.tipo) || ')', ', ' order by a.id) as materiales
				from materia m left join material a on a.materia_id = m.id
				group by m.id order by m.id desc limit 40""").query(Materia.class).list();
	}

	List<Material> materiales(long materia) {
		return jdbc.sql("""
				select id, titulo, tipo, lectura ->> 'resumen' as resumen, lectura ->> 'unidades' as unidades
				from material where materia_id = :m order by id""").param("m", materia).query(Material.class).list();
	}

	List<Titulo> secciones(long material) {
		return jdbc.sql("select id, titulo from seccion_material where material_id = :m order by orden limit 80")
			.param("m", material)
			.query(Titulo.class)
			.list();
	}

	/** Alcanza con que aparezca alguna palabra: van primero las secciones con más coincidencias. */
	List<Hallazgo> buscar(String consulta, Long materia) {
		return jdbc.sql("""
				select s.id, m.nombre as materia, a.titulo as material, s.titulo,
				       ts_headline('spanish', s.texto, q, 'MaxFragments=2, MaxWords=40, MinWords=15, StartSel="", StopSel=""') as fragmento
				from (select replace(plainto_tsquery('spanish', :q)::text, '&', '|')::tsquery as q) as consulta,
				     seccion_material s
				join material a on a.id = s.material_id join materia m on m.id = a.materia_id
				where s.busqueda @@ q and (:m::bigint is null or m.id = :m::bigint)
				order by ts_rank(s.busqueda, q) desc, s.id limit 6""")
			.param("q", consulta)
			.param("m", materia)
			.query(Hallazgo.class)
			.list();
	}

	Optional<Texto> leer(long seccion) {
		return jdbc.sql("""
				select m.nombre as materia, a.titulo as material, s.titulo, s.texto from seccion_material s
				join material a on a.id = s.material_id join materia m on m.id = a.materia_id where s.id = :id""")
			.param("id", seccion)
			.query(Texto.class)
			.optional();
	}

	List<Fuente> fuentes(Collection<Long> secciones) {
		if (secciones.isEmpty()) {
			return List.of();
		}
		return jdbc.sql("""
				select s.id as seccion_id, a.id as material_id, m.nombre as materia, a.titulo as material,
				       s.titulo as seccion, s.pagina
				from seccion_material s join material a on a.id = s.material_id join materia m on m.id = a.materia_id
				where s.id in (:ids)""").param("ids", secciones).query(Fuente.class).list();
	}

}
