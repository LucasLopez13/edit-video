package com.appmalu.cola;

import java.util.function.IntConsumer;

import com.appmalu.videos.EstadoVideo;
import com.appmalu.videos.Video;

/** Un trabajo de la cola. Tiene que poder repetirse: si la app se cierra a la mitad, se corre de nuevo. */
public interface Paso {

	TipoJob tipo();

	/** Estado del video mientras corre. */
	EstadoVideo durante();

	/** Estado del video al terminar bien, si no hay un paso siguiente. */
	EstadoVideo alTerminar();

	/** Estado del video si no se pudo hacer. */
	default EstadoVideo alFallar() {
		return EstadoVideo.ERROR;
	}

	/** El paso que sigue, o null. */
	TipoJob siguiente();

	/** @param progreso recibe el porcentaje, de 0 a 100 */
	void ejecutar(Video video, IntConsumer progreso) throws Exception;

}
