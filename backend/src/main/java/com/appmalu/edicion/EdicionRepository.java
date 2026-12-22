package com.appmalu.edicion;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

@Repository
class EdicionRepository {

	private final JdbcClient jdbc;

	private final JsonMapper json;

	EdicionRepository(JdbcClient jdbc, JsonMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	/** La de ese video o, si todavía no la tocó, la última que usó en otro, sin sus stickers. */
	Edicion buscar(UUID videoId) {
		return jdbc.sql("""
				select ritmo, estilo, color, case when video_id = :id then stickers else '[]' end as stickers
				from edicion order by (video_id = :id) desc, actualizada_en desc limit 1""")
			.param("id", videoId)
			.query((rs, fila) -> new Edicion(Ritmo.valueOf(rs.getString("ritmo")),
					Estilo.valueOf(rs.getString("estilo")), rs.getString("color"),
					json.readValue(rs.getString("stickers"), new TypeReference<List<Sticker>>() {
					})))
			.optional()
			.orElse(Edicion.INICIAL);
	}

	void guardar(UUID videoId, Edicion e) {
		jdbc.sql("""
				insert into edicion (video_id, ritmo, estilo, color, stickers)
				values (:id, :ritmo, :estilo, :color, cast(:stickers as jsonb))
				on conflict (video_id) do update
				set ritmo = :ritmo, estilo = :estilo, color = :color, stickers = cast(:stickers as jsonb),
				    actualizada_en = now()""")
			.param("id", videoId)
			.param("ritmo", e.ritmo().name())
			.param("estilo", e.estilo().name())
			.param("color", e.color())
			.param("stickers", json.writeValueAsString(e.stickers()))
			.update();
	}

}
