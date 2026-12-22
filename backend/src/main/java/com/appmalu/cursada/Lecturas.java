package com.appmalu.cursada;

import java.time.Duration;

import com.appmalu.cola.ErrorDefinitivo;
import com.appmalu.cursada.CursadaRepository.Pendiente;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Lee de a uno los materiales que se suben. Va aparte de la cola de videos porque casi no usa la
 * PC: así un apunte no espera a que termine un video.
 */
@Service
class Lecturas {

	private static final Logger log = LoggerFactory.getLogger(Lecturas.class);

	private static final int MAXIMO_INTENTOS = 3;

	private final CursadaRepository cursada;

	private final Lector lector;

	private final boolean activa;

	Lecturas(CursadaRepository cursada, Lector lector, @Value("${appmalu.cola-activa:true}") boolean activa) {
		this.cursada = cursada;
		this.lector = lector;
		this.activa = activa;
	}

	@EventListener(ApplicationReadyEvent.class)
	void alAbrir() {
		if (activa) {
			cursada.retomar();
		}
	}

	// La espera inicial deja que primero se retome lo que quedó a medias.
	@Scheduled(initialDelay = 5000, fixedDelay = 2000)
	void revisar() {
		while (activa && !Thread.currentThread().isInterrupted() && leerSiguiente()) {
			// Sigue hasta que no quede ninguno.
		}
	}

	/** Devuelve falso si no había ninguno. */
	boolean leerSiguiente() {
		Pendiente m = cursada.tomar().orElse(null);
		if (m == null) {
			return false;
		}
		if (m.intentos() > MAXIMO_INTENTOS) {
			cursada.fallar(m.id(), "Se interrumpió varias veces. Probá de nuevo.");
			return true;
		}
		try {
			cursada.terminar(m.id(), lector.leer(m, cursada.secciones(m.id())));
			log.info("Material {} leído", m.id());
		}
		catch (ErrorDefinitivo e) {
			log.warn("Material {} no se puede leer: {}", m.id(), e.getMessage());
			cursada.fallar(m.id(), e.getMessage());
		}
		catch (Exception e) {
			log.warn("Material {} falló (intento {})", m.id(), m.intentos(), e);
			if (m.intentos() >= MAXIMO_INTENTOS) {
				cursada.fallar(m.id(), "No se pudo leer. Revisá la conexión a internet y probá de nuevo.");
			}
			else {
				cursada.posponer(m.id(), Duration.ofSeconds(m.intentos() == 1 ? 10 : 60));
			}
		}
		return true;
	}

}
