package com.appmalu.cola;

import java.time.Duration;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class JobRepository {

	record Job(long id, UUID videoId, TipoJob tipo, int intentos) {
	}

	private final JdbcClient jdbc;

	JobRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	void crear(UUID videoId, TipoJob tipo) {
		jdbc.sql("insert into job (video_id, tipo) values (:video, :tipo)")
			.param("video", videoId)
			.param("tipo", tipo.name())
			.update();
	}

	/**
	 * Toma el más viejo que se pueda hacer: uno pendiente, o uno que quedó en curso pero sin
	 * latido porque la app se cerró.
	 */
	Optional<Job> tomar(Duration sinLatido) {
		return jdbc.sql("""
				update job set estado = 'EN_CURSO', intentos = intentos + 1, progreso = 0, error = null, latido = now()
				where id = (
				    select id from job
				    where (estado = 'PENDIENTE' and disponible_desde <= now())
				       or (estado = 'EN_CURSO' and latido < now() - :segundos * interval '1 second')
				    order by id limit 1 for update skip locked)
				returning id, video_id, tipo, intentos""")
			.param("segundos", sinLatido.toSeconds())
			.query((rs, fila) -> new Job(rs.getLong("id"), rs.getObject("video_id", UUID.class),
					TipoJob.valueOf(rs.getString("tipo")), rs.getInt("intentos")))
			.optional();
	}

	void latir(long id) {
		jdbc.sql("update job set latido = now() where id = :id and estado = 'EN_CURSO'").param("id", id).update();
	}

	void avanzar(long id, int progreso) {
		jdbc.sql("update job set progreso = :p, latido = now() where id = :id and estado = 'EN_CURSO'")
			.param("p", progreso)
			.param("id", id)
			.update();
	}

	/** Devuelve falso si el video se borró mientras tanto. */
	boolean terminar(long id) {
		return jdbc.sql("update job set estado = 'TERMINADO', progreso = 100 where id = :id").param("id", id).update() == 1;
	}

	void posponer(long id, Duration espera) {
		jdbc.sql("""
				update job set estado = 'PENDIENTE', disponible_desde = now() + :segundos * interval '1 second'
				where id = :id""").param("segundos", espera.toSeconds()).param("id", id).update();
	}

	void fallar(long id, String error) {
		jdbc.sql("update job set estado = 'ERROR', error = :error where id = :id")
			.param("error", error)
			.param("id", id)
			.update();
	}

	/** Vuelve a poner en la cola el paso que falló. */
	boolean reintentar(UUID videoId) {
		return jdbc.sql("""
				update job set estado = 'PENDIENTE', intentos = 0, progreso = 0, error = null, disponible_desde = now()
				where id = (select max(id) from job where video_id = :video) and estado = 'ERROR'""")
			.param("video", videoId)
			.update() == 1;
	}

}
