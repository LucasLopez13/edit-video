package com.appmalu.cola;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.function.IntConsumer;

import com.appmalu.TestcontainersConfiguration;
import com.appmalu.videos.EstadoVideo;
import com.appmalu.videos.Video;
import com.appmalu.videos.VideoBorrado;
import com.appmalu.videos.VideoRepository;
import com.appmalu.videos.VideoSubido;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
class ColaTest {

	interface Trabajo {

		void hacer(IntConsumer progreso) throws Exception;

	}

	@Autowired
	JobRepository jobs;

	@Autowired
	VideoRepository videos;

	@Autowired
	TransactionTemplate tx;

	@Autowired
	JdbcClient jdbc;

	Trabajo preparar = (p) -> {
	};

	Trabajo transcribir = (p) -> {
	};

	final List<String> hechos = new ArrayList<>();

	Cola cola;

	UUID id;

	@BeforeEach
	void unVideoSubido() {
		cola = new Cola(jobs, videos, tx, List.of(
				paso(TipoJob.PREPARAR, EstadoVideo.PREPARANDO, TipoJob.TRANSCRIBIR, (p) -> preparar.hacer(p)),
				paso(TipoJob.TRANSCRIBIR, EstadoVideo.TRANSCRIBIENDO, null, (p) -> transcribir.hacer(p))), false);
		id = UUID.randomUUID();
		videos.crear(id, "Apego", "videos/x/original.mp4", 10);
		videos.ponerEstado(id, EstadoVideo.SUBIDO);
		cola.alSubir(new VideoSubido(id));
	}

	@AfterEach
	void vaciar() {
		jdbc.sql("delete from video").update();
	}

	@Test
	void haceLosPasosEnOrdenYMuestraElAvance() {
		preparar = (p) -> {
			p.accept(40);
			assertThat(video().estado()).isEqualTo(EstadoVideo.PREPARANDO);
			assertThat(video().progreso()).isEqualTo(40);
			p.accept(30);
			assertThat(video().progreso()).isEqualTo(40);
		};
		vaciarCola();
		assertThat(hechos).containsExactly("PREPARAR", "TRANSCRIBIR");
		assertThat(video().estado()).isEqualTo(EstadoVideo.LISTO_PARA_REVISAR);
		assertThat(video().progreso()).isNull();
	}

	@Test
	void unaFallaPasajeraSeReintentaYDespuesDeTresQuedaEnError() {
		preparar = (p) -> {
			throw new IOException("sin red");
		};
		for (int i = 1; i <= 3; i++) {
			assertThat(cola.procesarSiguiente()).isTrue();
			assertThat(video().estado()).isEqualTo(i < 3 ? EstadoVideo.PREPARANDO : EstadoVideo.ERROR);
			assertThat(cola.procesarSiguiente()).as("espera antes de reintentar").isFalse();
			jdbc.sql("update job set disponible_desde = now()").update();
		}
		assertThat(video().error()).isEqualTo("Algo salió mal al procesarlo. Probá de nuevo.");
	}

	@Test
	void unErrorDefinitivoNoSeReintentaPeroEllaPuedePedirlo() {
		transcribir = (p) -> {
			throw new ErrorDefinitivo("Se terminó el crédito de Deepgram.");
		};
		vaciarCola();
		assertThat(video().estado()).isEqualTo(EstadoVideo.ERROR);
		assertThat(video().error()).isEqualTo("Se terminó el crédito de Deepgram.");

		transcribir = (p) -> {
		};
		hechos.clear();
		assertThat(cola.reintentar(id)).isTrue();
		assertThat(video().estado()).isEqualTo(EstadoVideo.SUBIDO);
		assertThat(video().error()).isNull();
		assertThat(cola.reintentar(id)).as("dos toques seguidos").isFalse();
		vaciarCola();
		assertThat(hechos).as("sigue desde el paso que falló").containsExactly("TRANSCRIBIR");
		assertThat(video().estado()).isEqualTo(EstadoVideo.LISTO_PARA_REVISAR);
	}

	@Test
	void siLaAppSeCerroALaMitadLoRetoma() {
		assertThat(jobs.tomar(java.time.Duration.ofSeconds(30))).isPresent();
		assertThat(cola.procesarSiguiente()).as("otro lo está haciendo").isFalse();
		jdbc.sql("update job set latido = now() - interval '31 seconds'").update();
		vaciarCola();
		assertThat(video().estado()).isEqualTo(EstadoVideo.LISTO_PARA_REVISAR);
	}

	@Test
	void siSiempreSeCierraALaMitadNoLoIntentaPorSiempre() {
		jdbc.sql("update job set estado = 'EN_CURSO', intentos = 3, latido = now() - interval '1 hour'").update();
		cola.procesarSiguiente();
		assertThat(hechos).isEmpty();
		assertThat(video().estado()).isEqualTo(EstadoVideo.ERROR);
	}

	@Test
	void borrarUnVideoCortaLoQueSeEstabaHaciendo() throws Exception {
		var empezo = new CountDownLatch(1);
		preparar = (p) -> {
			empezo.countDown();
			Thread.sleep(60_000);
		};
		Thread trabajo = Thread.ofPlatform().start(() -> cola.procesarSiguiente());
		empezo.await();
		videos.borrar(id);
		long inicio = System.nanoTime();
		cola.alBorrar(new VideoBorrado(id));
		assertThat(System.nanoTime() - inicio).isLessThan(5_000_000_000L);
		trabajo.join(5000);
		assertThat(trabajo.isAlive()).isFalse();
		assertThat(cola.procesarSiguiente()).isFalse();
	}

	private Video video() {
		return videos.buscar(id).orElseThrow();
	}

	private void vaciarCola() {
		while (cola.procesarSiguiente()) {
			// Hasta que no quede nada.
		}
	}

	private Paso paso(TipoJob tipo, EstadoVideo durante, TipoJob siguiente, Trabajo trabajo) {
		return new Paso() {
			@Override
			public TipoJob tipo() {
				return tipo;
			}

			@Override
			public EstadoVideo durante() {
				return durante;
			}

			@Override
			public EstadoVideo alTerminar() {
				return EstadoVideo.LISTO_PARA_REVISAR;
			}

			@Override
			public TipoJob siguiente() {
				return siguiente;
			}

			@Override
			public void ejecutar(Video video, IntConsumer progreso) throws Exception {
				hechos.add(tipo.name());
				trabajo.hacer(progreso);
			}
		};
	}

}
