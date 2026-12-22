package com.appmalu.edicion;

import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class EdicionRepository {

	private final JdbcClient jdbc;

	EdicionRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** La de ese video o, si todavía no la tocó, la última que usó en otro. */
	Edicion buscar(UUID videoId) {
		return jdbc.sql("""
				select ritmo, estilo, color from edicion
				order by (video_id = :id) desc, actualizada_en desc limit 1""")
			.param("id", videoId)
			.query(Edicion.class)
			.optional()
			.orElse(Edicion.INICIAL);
	}

	void guardar(UUID videoId, Edicion e) {
		jdbc.sql("""
				insert into edicion (video_id, ritmo, estilo, color) values (:id, :ritmo, :estilo, :color)
				on conflict (video_id) do update
				set ritmo = :ritmo, estilo = :estilo, color = :color, actualizada_en = now()""")
			.param("id", videoId)
			.param("ritmo", e.ritmo().name())
			.param("estilo", e.estilo().name())
			.param("color", e.color())
			.update();
	}

}
