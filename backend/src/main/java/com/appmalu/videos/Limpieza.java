package com.appmalu.videos;

import java.io.IOException;
import java.time.Instant;
import java.util.concurrent.TimeUnit;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** A los pocos días de terminado un video borra el original y deja solo el video final. */
@Component
public class Limpieza {

	private static final Logger log = LoggerFactory.getLogger(Limpieza.class);

	private final VideoRepository videos;

	private final Almacen almacen;

	private final TransactionTemplate tx;

	Limpieza(VideoRepository videos, Almacen almacen, TransactionTemplate tx) {
		this.videos = videos;
		this.almacen = almacen;
		this.tx = tx;
	}

	/** Los videos borrados mientras alguien los miraba. */
	@Scheduled(initialDelay = 1, fixedDelay = 60, timeUnit = TimeUnit.MINUTES)
	public void borrarPendientes() throws IOException {
		almacen.borrarPendientes();
	}

	@Scheduled(initialDelay = 2, fixedDelay = 60, timeUnit = TimeUnit.MINUTES)
	public void borrarOriginales() {
		for (Video v : videos.listar(EstadoVideo.TERMINADO)) {
			if (v.archivo() == null) {
				continue;
			}
			// La fila queda tomada mientras se borra: si justo pidió armarlo de nuevo, uno de los dos espera.
			tx.executeWithoutResult((t) -> {
				try {
					if (videos.tomarTerminado(v.id())
							&& almacen.editableHasta(v).filter((h) -> h.isBefore(Instant.now())).isPresent()) {
						almacen.borrarOriginal(v);
						log.info("Original de {} borrado", v.id());
					}
				}
				catch (IOException e) {
					// Alguien lo está mirando: se intenta en la próxima.
					log.warn("No se pudo borrar el original de {}", v.id(), e);
				}
			});
		}
	}

}
