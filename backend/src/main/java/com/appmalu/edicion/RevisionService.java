package com.appmalu.edicion;

import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.appmalu.cola.Cola;
import com.appmalu.cola.TipoJob;
import com.appmalu.transcripcion.Palabra;
import com.appmalu.transcripcion.TranscripcionRepository;
import com.appmalu.videos.Almacen;
import com.appmalu.videos.EstadoVideo;
import com.appmalu.videos.Video;
import com.appmalu.videos.VideoRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Lo que ella cambia antes de armar el video. */
@Service
class RevisionService {

	/**
	 * Todo lo que necesita la pantalla. Los tiempos son del original, en segundos.
	 *
	 * @param tramos lo que queda: pares de inicio y fin
	 * @param duracionFinal lo que va a durar el video ya cortado
	 */
	record Revision(List<Palabra> palabras, Edicion edicion, List<double[]> tramos, List<Grupo> grupos,
			double duracionFinal) {
	}

	private final VideoRepository videos;

	private final TranscripcionRepository transcripciones;

	private final EdicionRepository ediciones;

	private final Cola cola;

	private final Almacen almacen;

	RevisionService(VideoRepository videos, TranscripcionRepository transcripciones, EdicionRepository ediciones,
			Cola cola, Almacen almacen) {
		this.videos = videos;
		this.transcripciones = transcripciones;
		this.ediciones = ediciones;
		this.cola = cola;
		this.almacen = almacen;
	}

	Revision ver(UUID id) {
		Video video = videos.buscar(id).orElseThrow(RevisionService::noEsta);
		List<Palabra> palabras = palabras(id);
		Edicion edicion = ediciones.buscar(id);
		Cortes cortes = Cortes.calcular(palabras, video.duracion(), edicion.ritmo());
		return new Revision(palabras, edicion, cortes.tramos()
			.stream()
			.map((s) -> new double[] { s.ini() / (double) Cortes.FPS, s.fin() / (double) Cortes.FPS })
			.toList(), Grupo.armar(palabras, cortes), cortes.duracion());
	}

	@Transactional
	Revision editar(UUID id, Edicion edicion) {
		if (edicion.stickers().stream().anyMatch((s) -> getClass().getResource(s.recurso()) == null)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}
		abrir(id);
		ediciones.guardar(id, edicion);
		return ver(id);
	}

	/** Cambia el texto y conserva los tiempos. Vacío: se escucha pero no se escribe. */
	@Transactional
	Revision corregir(UUID id, int palabra, String texto) {
		abrir(id);
		List<Palabra> palabras = new ArrayList<>(palabras(id));
		if (palabra < 0 || palabra >= palabras.size()) {
			throw noEsta();
		}
		Palabra p = palabras.get(palabra);
		// Lo que escribió ella ya no es dudoso.
		palabras.set(palabra, new Palabra(p.id(), texto.strip().replaceAll("\\s+", " "), p.inicio(), p.fin(), 1));
		transcripciones.corregir(id, palabras);
		return ver(id);
	}

	@Transactional
	void armar(UUID id) {
		abrir(id);
		if (palabras(id).stream().allMatch((p) -> p.fin() <= p.inicio())) {
			throw noEsta();
		}
		// Queda fija aunque después use otra en otro video.
		ediciones.guardar(id, ediciones.buscar(id));
		videos.ponerEstado(id, EstadoVideo.RENDERIZANDO);
		cola.encolar(id, TipoJob.RENDERIZAR);
	}

	/** Deja el video en revisión y bloquea su fila hasta terminar. No se puede mientras se procesa. */
	private void abrir(UUID id) {
		if (videos.cambiarEstado(id, EstadoVideo.LISTO_PARA_REVISAR, EstadoVideo.LISTO_PARA_REVISAR)) {
			return;
		}
		// Si el original ya se limpió sigue terminado: el error deshace el cambio de estado.
		if (!videos.cambiarEstado(id, EstadoVideo.TERMINADO, EstadoVideo.LISTO_PARA_REVISAR)
				|| !Files.exists(almacen.resolver(videos.buscar(id).orElseThrow().archivo()))) {
			throw new ResponseStatusException(HttpStatus.CONFLICT);
		}
	}

	private List<Palabra> palabras(UUID id) {
		return transcripciones.buscar(id).orElseThrow(RevisionService::noEsta);
	}

	private static ResponseStatusException noEsta() {
		return new ResponseStatusException(HttpStatus.NOT_FOUND);
	}

}
