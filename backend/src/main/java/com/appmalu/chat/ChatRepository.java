package com.appmalu.chat;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

@Repository
class ChatRepository {

	record Conversacion(long id, String titulo, Instant ultimoMensaje) {
	}

	/** De qué parte de sus apuntes sale algo que dijo la IA. */
	record Fuente(long seccionId, long materialId, String materia, String material, String seccion, Integer pagina) {
	}

	record Mensaje(long id, String rol, String contenido, List<Fuente> fuentes, String estado, String error) {

		boolean esDeElla() {
			return rol.equals("ELLA");
		}
	}

	record Resumen(String texto, long hasta) {
	}

	private final JdbcClient jdbc;

	private final JsonMapper json;

	ChatRepository(JdbcClient jdbc, JsonMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	List<Conversacion> listar() {
		return jdbc.sql("""
				select c.id, c.titulo, max(m.creado_en) as ultimo_mensaje
				from conversacion c join mensaje m on m.conversacion_id = c.id
				group by c.id order by max(m.id) desc""").query(Conversacion.class).list();
	}

	Optional<String> titulo(long id) {
		return jdbc.sql("select titulo from conversacion where id = :id").param("id", id).query(String.class).optional();
	}

	long crear(String titulo) {
		return jdbc.sql("insert into conversacion (titulo) values (:t) returning id")
			.param("t", titulo)
			.query(Long.class)
			.single();
	}

	boolean borrar(long id) {
		return jdbc.sql("delete from conversacion where id = :id").param("id", id).update() == 1;
	}

	List<Mensaje> mensajes(long conversacion) {
		return jdbc.sql("""
				select id, rol, contenido, fuentes::text, estado, error from mensaje
				where conversacion_id = :c order by id""")
			.param("c", conversacion)
			.query((rs, n) -> new Mensaje(rs.getLong("id"), rs.getString("rol"), rs.getString("contenido"),
					json.readValue(rs.getString("fuentes"), new TypeReference<List<Fuente>>() {
					}), rs.getString("estado"), rs.getString("error")))
			.list();
	}

	/**
	 * Guarda lo que escribió ella y reserva el lugar de la respuesta. Falla con
	 * DuplicateKeyException si todavía se está escribiendo la anterior.
	 * @return el id de la respuesta
	 */
	@Transactional
	long preguntar(long conversacion, String texto) {
		jdbc.sql("insert into mensaje (conversacion_id, rol, contenido) values (:c, 'ELLA', :t)")
			.param("c", conversacion)
			.param("t", texto)
			.update();
		return reservar(conversacion);
	}

	/** Descarta la última respuesta si falló y reserva el lugar de otra. Vacío si no falló. */
	@Transactional
	Optional<Long> reintentar(long conversacion) {
		int borrados = jdbc.sql("""
				delete from mensaje where estado = 'ERROR'
				and id = (select max(id) from mensaje where conversacion_id = :c)""").param("c", conversacion).update();
		return borrados == 0 ? Optional.empty() : Optional.of(reservar(conversacion));
	}

	private long reservar(long conversacion) {
		return jdbc.sql("""
				insert into mensaje (conversacion_id, rol, estado) values (:c, 'IA', 'ESCRIBIENDO') returning id""")
			.param("c", conversacion)
			.query(Long.class)
			.single();
	}

	void terminar(long mensaje, String contenido, List<Fuente> fuentes) {
		jdbc.sql("update mensaje set estado = 'LISTO', contenido = :t, fuentes = :f::jsonb where id = :id")
			.param("t", contenido)
			.param("f", json.writeValueAsString(fuentes))
			.param("id", mensaje)
			.update();
	}

	void fallar(long mensaje, String error) {
		jdbc.sql("update mensaje set estado = 'ERROR', error = :e where id = :id")
			.param("e", error)
			.param("id", mensaje)
			.update();
	}

	/** Las respuestas que quedaron a medias porque la app se cerró. */
	void cortarPendientes() {
		jdbc.sql("""
				update mensaje set estado = 'ERROR', error = 'La respuesta se interrumpió. Probá de nuevo.'
				where estado = 'ESCRIBIENDO'""").update();
	}

	Resumen resumen(long conversacion) {
		return jdbc.sql("select coalesce(resumen, '') as texto, resumen_hasta as hasta from conversacion where id = :c")
			.param("c", conversacion)
			.query(Resumen.class)
			.single();
	}

	void guardarResumen(long conversacion, String texto, long hasta) {
		jdbc.sql("update conversacion set resumen = :t, resumen_hasta = :h where id = :c")
			.param("t", texto)
			.param("h", hasta)
			.param("c", conversacion)
			.update();
	}

}
