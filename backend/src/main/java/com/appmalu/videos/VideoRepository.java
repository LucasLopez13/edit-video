package com.appmalu.videos;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class VideoRepository {

	private final JdbcClient jdbc;

	VideoRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Del más nuevo al más viejo. */
	public List<Video> listar() {
		return jdbc.sql("select id, titulo, estado, creado_en from video order by creado_en desc, id")
			.query((rs, fila) -> new Video(
					rs.getObject("id", UUID.class),
					rs.getString("titulo"),
					EstadoVideo.valueOf(rs.getString("estado")),
					rs.getObject("creado_en", OffsetDateTime.class).toInstant()))
			.list();
	}

}
