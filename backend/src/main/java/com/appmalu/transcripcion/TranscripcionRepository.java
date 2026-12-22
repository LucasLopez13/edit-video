package com.appmalu.transcripcion;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

@Repository
public class TranscripcionRepository {

	private final JdbcClient jdbc;

	private final JsonMapper json;

	TranscripcionRepository(JdbcClient jdbc, JsonMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	/** Las corregidas por ella o, si no tocó nada, las originales. */
	public Optional<List<Palabra>> buscar(UUID videoId) {
		return jdbc.sql("select coalesce(corregidas, originales) from transcripcion where video_id = :id")
			.param("id", videoId)
			.query(String.class)
			.optional()
			.map((texto) -> json.readValue(texto, new TypeReference<List<Palabra>>() {
			}));
	}

	public void corregir(UUID videoId, List<Palabra> palabras) {
		jdbc.sql("update transcripcion set corregidas = cast(:palabras as jsonb) where video_id = :id")
			.param("id", videoId)
			.param("palabras", json.writeValueAsString(palabras))
			.update();
	}

	void guardar(UUID videoId, String proveedor, List<Palabra> palabras) {
		jdbc.sql("""
				insert into transcripcion (video_id, proveedor, originales)
				values (:id, :proveedor, cast(:palabras as jsonb))""")
			.param("id", videoId)
			.param("proveedor", proveedor)
			.param("palabras", json.writeValueAsString(palabras))
			.update();
	}

}
