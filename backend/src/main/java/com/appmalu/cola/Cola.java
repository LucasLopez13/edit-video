package com.appmalu.cola;

import java.time.Duration;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.IntConsumer;

import com.appmalu.cola.JobRepository.Job;
import com.appmalu.comun.Energia;
import com.appmalu.videos.EstadoVideo;
import com.appmalu.videos.Video;
import com.appmalu.videos.VideoBorrado;
import com.appmalu.videos.VideoRepository;
import com.appmalu.videos.VideoSubido;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** Procesa los videos de a un paso por vez, para no saturar la PC. */
@Service
public class Cola {

	private static final Logger log = LoggerFactory.getLogger(Cola.class);

	private static final int MAXIMO_INTENTOS = 3;

	private static final Duration SIN_LATIDO = Duration.ofSeconds(30);

	private final JobRepository jobs;

	private final VideoRepository videos;

	private final TransactionTemplate tx;

	private final Map<TipoJob, Paso> pasos = new EnumMap<>(TipoJob.class);

	private final boolean activa;

	/** Lo que se está procesando ahora. Todo acceso, con el candado de esta clase. */
	private Job actual;

	private Thread hilo;

	Cola(JobRepository jobs, VideoRepository videos, TransactionTemplate tx, List<Paso> pasos,
			@Value("${appmalu.cola-activa:true}") boolean activa) {
		this.jobs = jobs;
		this.videos = videos;
		this.tx = tx;
		pasos.forEach((p) -> this.pasos.put(p.tipo(), p));
		this.activa = activa;
	}

	@EventListener
	void alSubir(VideoSubido evento) {
		encolar(evento.id(), TipoJob.PREPARAR);
	}

	public void encolar(UUID videoId, TipoJob tipo) {
		jobs.crear(videoId, tipo);
	}

	/** Corta lo que se esté haciendo con ese video y espera a que suelte sus archivos. */
	@EventListener
	synchronized void alBorrar(VideoBorrado evento) {
		if (actual == null || !actual.videoId().equals(evento.id())) {
			return;
		}
		long id = actual.id();
		hilo.interrupt();
		long limite = System.nanoTime() + Duration.ofSeconds(10).toNanos();
		try {
			while (actual != null && actual.id() == id && System.nanoTime() < limite) {
				wait(200);
			}
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}

	/** Devuelve falso si no había nada para reintentar. */
	public boolean reintentar(UUID videoId) {
		return Boolean.TRUE.equals(tx.execute((t) -> {
			boolean habia = jobs.reintentar(videoId);
			if (habia) {
				videos.cambiarEstado(videoId, EstadoVideo.ERROR, EstadoVideo.SUBIDO);
			}
			return habia;
		}));
	}

	@Scheduled(fixedDelay = 2000)
	void revisar() {
		while (activa && !Thread.currentThread().isInterrupted() && procesarSiguiente()) {
			// Sigue hasta vaciar la cola.
		}
	}

	@Scheduled(fixedDelay = 5000)
	void latir() {
		Job j;
		synchronized (this) {
			j = actual;
		}
		if (j != null) {
			Energia.mantenerDespierta();
			jobs.latir(j.id());
		}
	}

	/** Devuelve falso si no había trabajo. */
	boolean procesarSiguiente() {
		Job job = jobs.tomar(SIN_LATIDO).orElse(null);
		if (job == null) {
			return false;
		}
		synchronized (this) {
			actual = job;
			hilo = Thread.currentThread();
		}
		try {
			procesar(job);
		}
		finally {
			synchronized (this) {
				actual = null;
				hilo = null;
				notifyAll();
			}
		}
		return true;
	}

	private void procesar(Job job) {
		Paso paso = pasos.get(job.tipo());
		Video video = videos.buscar(job.videoId()).orElse(null);
		if (video == null) {
			return;
		}
		if (job.intentos() > MAXIMO_INTENTOS) {
			fallar(job, "Se interrumpió varias veces. Probá de nuevo.");
			return;
		}
		videos.ponerEstado(video.id(), paso.durante());
		long inicio = System.nanoTime();
		try {
			paso.ejecutar(video, avance(job));
			tx.executeWithoutResult((t) -> {
				if (!jobs.terminar(job.id())) {
					return;
				}
				if (paso.siguiente() != null) {
					jobs.crear(video.id(), paso.siguiente());
				}
				else {
					videos.ponerEstado(video.id(), paso.alTerminar());
				}
			});
			log.info("{} de {} listo en {} s", job.tipo(), video.id(), (System.nanoTime() - inicio) / 1_000_000_000);
		}
		catch (InterruptedException e) {
			// Se borró el video o se está cerrando la app. En ese caso queda sin latido y se retoma al volver.
			log.info("{} de {} interrumpido", job.tipo(), video.id());
			if (videos.buscar(video.id()).isPresent()) {
				Thread.currentThread().interrupt();
			}
		}
		catch (ErrorDefinitivo e) {
			log.warn("{} de {} no se puede hacer: {}", job.tipo(), video.id(), e.getMessage());
			fallar(job, e.getMessage());
		}
		catch (Exception e) {
			log.warn("{} de {} falló (intento {})", job.tipo(), video.id(), job.intentos(), e);
			if (job.intentos() >= MAXIMO_INTENTOS) {
				fallar(job, "Algo salió mal al procesarlo. Probá de nuevo.");
			}
			else {
				jobs.posponer(job.id(), Duration.ofSeconds(job.intentos() == 1 ? 10 : 60));
			}
		}
	}

	private void fallar(Job job, String mensaje) {
		tx.executeWithoutResult((t) -> {
			jobs.fallar(job.id(), mensaje);
			videos.ponerEstado(job.videoId(), pasos.get(job.tipo()).alFallar());
		});
	}

	/** Guarda el avance solo cuando cambia el porcentaje. */
	private IntConsumer avance(Job job) {
		int[] ultimo = { 0 };
		return (p) -> {
			int nuevo = Math.clamp(p, 0, 99);
			if (nuevo > ultimo[0]) {
				ultimo[0] = nuevo;
				jobs.avanzar(job.id(), nuevo);
			}
		};
	}

}
