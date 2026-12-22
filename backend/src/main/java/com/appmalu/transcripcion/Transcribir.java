package com.appmalu.transcripcion;

import java.util.List;
import java.util.function.IntConsumer;

import com.appmalu.cola.ErrorDefinitivo;
import com.appmalu.cola.Paso;
import com.appmalu.cola.TipoJob;
import com.appmalu.glosario.GlosarioRepository;
import com.appmalu.videos.Almacen;
import com.appmalu.videos.EstadoVideo;
import com.appmalu.videos.Video;
import org.springframework.stereotype.Component;

@Component
class Transcribir implements Paso {

	private final Transcriptor transcriptor;

	private final TranscripcionRepository transcripciones;

	private final GlosarioRepository glosario;

	private final Almacen almacen;

	Transcribir(Transcriptor transcriptor, TranscripcionRepository transcripciones, GlosarioRepository glosario,
			Almacen almacen) {
		this.transcriptor = transcriptor;
		this.transcripciones = transcripciones;
		this.glosario = glosario;
		this.almacen = almacen;
	}

	@Override
	public TipoJob tipo() {
		return TipoJob.TRANSCRIBIR;
	}

	@Override
	public EstadoVideo durante() {
		return EstadoVideo.TRANSCRIBIENDO;
	}

	@Override
	public EstadoVideo alTerminar() {
		return EstadoVideo.LISTO_PARA_REVISAR;
	}

	@Override
	public TipoJob siguiente() {
		return null;
	}

	@Override
	public void ejecutar(Video video, IntConsumer progreso) throws Exception {
		if (transcripciones.buscar(video.id()).isPresent()) {
			return; // Ya se pagó en un intento anterior.
		}
		List<Palabra> palabras = transcriptor.transcribir(almacen.deVideo(video, Almacen.AUDIO),
				glosario.paraTranscribir());
		if (palabras.isEmpty()) {
			throw new ErrorDefinitivo("No se escuchó ninguna voz en el video.");
		}
		transcripciones.guardar(video.id(), transcriptor.nombre(), palabras);
	}

}
