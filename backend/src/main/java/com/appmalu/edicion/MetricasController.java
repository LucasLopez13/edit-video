package com.appmalu.edicion;

import com.appmalu.cursada.IdeaRepository;
import com.appmalu.transcripcion.TranscripcionRepository;
import com.appmalu.videos.EstadoVideo;
import com.appmalu.videos.Video;
import com.appmalu.videos.VideoRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Los números de la pantalla principal. */
@RestController
class MetricasController {

	/**
	 * @param duracion segundos de video terminado
	 * @param silencio segundos que se sacaron de esos videos
	 * @param porGrabar ideas guardadas que todavía no grabó
	 * @param proxima la última que guardó de esas; null si no hay
	 * @param apuntes materiales que la IA ya leyó
	 */
	record Metricas(int terminados, double duracion, double silencio, int porGrabar, Proxima proxima, int apuntes,
			int materias) {
	}

	record Proxima(String titulo, String materia) {
	}

	private final VideoRepository videos;

	private final TranscripcionRepository transcripciones;

	private final EdicionRepository ediciones;

	private final IdeaRepository ideas;

	private final JdbcClient jdbc;

	MetricasController(VideoRepository videos, TranscripcionRepository transcripciones, EdicionRepository ediciones,
			IdeaRepository ideas, JdbcClient jdbc) {
		this.videos = videos;
		this.transcripciones = transcripciones;
		this.ediciones = ediciones;
		this.ideas = ideas;
		this.jdbc = jdbc;
	}

	@GetMapping("/api/metricas")
	Metricas ver() {
		var terminados = videos.listar(EstadoVideo.TERMINADO);
		double original = 0;
		double cortado = 0;
		for (Video v : terminados) {
			var palabras = transcripciones.buscar(v.id());
			if (palabras.isPresent() && v.duracion() != null) {
				original += v.duracion();
				cortado += Cortes.calcular(palabras.get(), v.duracion(), ediciones.buscar(v.id()).ritmo()).duracion();
			}
		}
		var porGrabar = ideas.guardadas().stream().filter((i) -> i.estado().equals("GUARDADA")).toList();
		Proxima proxima = porGrabar.isEmpty() ? null
				: new Proxima(porGrabar.getFirst().titulo(), porGrabar.getFirst().materia());
		return new Metricas(terminados.size(), cortado, original - cortado, porGrabar.size(), proxima,
				contar("select count(*) from material where estado = 'LISTO'"), contar("select count(*) from materia"));
	}

	private int contar(String sql) {
		return jdbc.sql(sql).query(Integer.class).single();
	}

}
