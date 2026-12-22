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

	private static final String CAMPOS = """
			select v.id, v.titulo, v.estado, v.creado_en, v.archivo, v.tamano, v.duracion, j.progreso, j.error
			from video v
			left join lateral (
			    select case when estado = 'EN_CURSO' then progreso end as progreso, error
			    from job where video_id = v.id order by id desc limit 1) j on true
			""";

	private final JdbcClient jdbc;

	VideoRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Del más nuevo al más viejo. */
	public List<Video> listar() {
		return jdbc.sql(CAMPOS + "order by v.creado_en desc, v.id").query(VideoRepository::leer).list();
	}

	public List<Video> listar(EstadoVideo estado) {
		return jdbc.sql(CAMPOS + "where v.estado = :estado")
			.param("estado", estado.name())
			.query(VideoRepository::leer)
			.list();
	}

	public Optional<Video> buscar(UUID id) {
		return jdbc.sql(CAMPOS + "where v.id = :id").param("id", id).query(VideoRepository::leer).optional();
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

	void renombrar(UUID id, String titulo) {
		jdbc.sql("update video set titulo = :titulo where id = :id").param("id", id).param("titulo", titulo).update();
	}

	/** Solo cambia si está en el estado esperado, para no pisar un avance posterior. */
	public boolean cambiarEstado(UUID id, EstadoVideo desde, EstadoVideo hasta) {
		return jdbc.sql("update video set estado = :hasta where id = :id and estado = :desde")
			.param("id", id)
			.param("desde", desde.name())
			.param("hasta", hasta.name())
			.update() == 1;
	}

	/** Reserva la fila hasta el final de la transacción. Falso si ya no está terminado. */
	boolean tomarTerminado(UUID id) {
		return jdbc.sql("select 1 from video where id = :id and estado = 'TERMINADO' for update")
			.param("id", id)
			.query(Integer.class)
			.optional()
			.isPresent();
	}

	public void ponerEstado(UUID id, EstadoVideo estado) {
		jdbc.sql("update video set estado = :estado where id = :id")
			.param("id", id)
			.param("estado", estado.name())
			.update();
	}

	/** @param metadatos JSON con lo que se sabe del original */
	public void guardarDatos(UUID id, double duracion, String metadatos) {
		jdbc.sql("update video set duracion = :duracion, metadatos = cast(:metadatos as jsonb) where id = :id")
			.param("id", id)
			.param("duracion", duracion)
			.param("metadatos", metadatos)
			.update();
	}

	/** Si el original tiene colores HDR, que hay que convertir. */
	public boolean esHdr(UUID id) {
		return jdbc.sql("select coalesce((metadatos ->> 'hdr')::boolean, false) from video where id = :id")
			.param("id", id)
			.query(Boolean.class)
			.single();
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
				rs.getObject("tamano", Long.class),
				rs.getObject("duracion", Double.class),
				rs.getObject("progreso", Integer.class),
				rs.getString("error"));
	}

}
