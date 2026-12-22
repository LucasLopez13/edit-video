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

	public record Termino(long id, String termino, String categoria) {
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

	/** Los que salieron de los materiales de una materia y ella todavía no revisó. */
	public List<Termino> sugeridos(long materiaId) {
		return jdbc.sql("""
				select t.id, t.termino, t.categoria from termino_glosario t join material m on m.id = t.material_id
				where t.estado = 'SUGERIDO' and m.materia_id = :m order by t.id""")
			.param("m", materiaId)
			.query(Termino.class)
			.list();
	}

	/** Las que propuso la IA en el chat, sin un material de origen. */
	List<Termino> sugeridosEnElChat() {
		return jdbc.sql("""
				select id, termino, categoria from termino_glosario
				where estado = 'SUGERIDO' and material_id is null order by id""").query(Termino.class).list();
	}

	/** Falso si ya estaba, aunque ella lo haya rechazado. */
	public boolean sugerir(String termino) {
		return jdbc.sql("""
				insert into termino_glosario (termino, estado) values (:t, 'SUGERIDO')
				on conflict (lower(termino)) do nothing""").param("t", termino).update() == 1;
	}

	/** Aprueba o rechaza una sugerencia. Falso si ya no está. */
	boolean resolver(long id, boolean aprobar) {
		return jdbc.sql("update termino_glosario set estado = :e where id = :id")
			.param("e", aprobar ? "APROBADO" : "RECHAZADO")
			.param("id", id)
			.update() == 1;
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
