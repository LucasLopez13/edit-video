package com.appmalu.videos;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class VideoRepository {

	private static final String CAMPOS = "select id, titulo, estado, creado_en, archivo, tamano from video ";

	private final JdbcClient jdbc;

	VideoRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Del más nuevo al más viejo. */
	public List<Video> listar() {
		return jdbc.sql(CAMPOS + "order by creado_en desc, id").query(VideoRepository::leer).list();
	}

	public List<Video> listar(EstadoVideo estado) {
		return jdbc.sql(CAMPOS + "where estado = :estado")
			.param("estado", estado.name())
			.query(VideoRepository::leer)
			.list();
	}

	public Optional<Video> buscar(UUID id) {
		return jdbc.sql(CAMPOS + "where id = :id").param("id", id).query(VideoRepository::leer).optional();
	}

	/** Crea el video en estado SUBIENDO. */
	public void crear(UUID id, String titulo, String archivo, long tamano) {
		jdbc.sql("""
				insert into video (id, titulo, estado, archivo, tamano)
				values (:id, :titulo, 'SUBIENDO', :archivo, :tamano)""")
			.param("id", id)
			.param("titulo", titulo)
			.param("archivo", archivo)
			.param("tamano", tamano)
			.update();
	}

	/** Solo cambia si está en el estado esperado, para no pisar un avance posterior. */
	public boolean cambiarEstado(UUID id, EstadoVideo desde, EstadoVideo hasta) {
		return jdbc.sql("update video set estado = :hasta where id = :id and estado = :desde")
			.param("id", id)
			.param("desde", desde.name())
			.param("hasta", hasta.name())
			.update() == 1;
	}

	public boolean borrar(UUID id) {
		return jdbc.sql("delete from video where id = :id").param("id", id).update() == 1;
	}

	private static Video leer(ResultSet rs, int fila) throws SQLException {
		return new Video(
				rs.getObject("id", UUID.class),
				rs.getString("titulo"),
				EstadoVideo.valueOf(rs.getString("estado")),
				rs.getObject("creado_en", OffsetDateTime.class).toInstant(),
				rs.getString("archivo"),
				rs.getObject("tamano", Long.class));
	}

}
