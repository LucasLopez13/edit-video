package com.appmalu.glosario;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class GlosarioRepository {

	/** Deepgram acepta hasta 100 términos o 500 tokens: con esto queda margen. */
	private static final int MAXIMO_TERMINOS = 50;

	private static final int MAXIMO_LETRAS = 1000;

	record Termino(long id, String termino, String categoria) {
	}

	private final JdbcClient jdbc;

	GlosarioRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Los aprobados que entran en una transcripción: primero los prioritarios y los más nuevos. */
	public List<String> paraTranscribir() {
		List<String> elegidos = new ArrayList<>();
		int letras = 0;
		for (String t : jdbc.sql("""
				select termino from termino_glosario where estado = 'APROBADO'
				order by prioridad desc, id desc limit :maximo""")
			.param("maximo", MAXIMO_TERMINOS)
			.query(String.class)
			.list()) {
			letras += t.length();
			if (letras > MAXIMO_LETRAS) {
				break;
			}
			elegidos.add(t);
		}
		return elegidos;
	}

	List<Termino> aprobados() {
		return jdbc.sql("""
				select id, termino, categoria from termino_glosario
				where estado = 'APROBADO' order by lower(termino)""").query(Termino.class).list();
	}

	/** Vacío si ya estaba. Si estaba sugerido o rechazado, queda aprobado. */
	Optional<Termino> agregar(String termino) {
		return jdbc.sql("""
				insert into termino_glosario (termino) values (:t)
				on conflict (lower(termino)) do update set estado = 'APROBADO'
				where termino_glosario.estado <> 'APROBADO'
				returning id, termino, categoria""").param("t", termino).query(Termino.class).optional();
	}

	void borrar(long id) {
		jdbc.sql("delete from termino_glosario where id = :id").param("id", id).update();
	}

}
