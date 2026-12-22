package com.appmalu.uploads;

import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

import com.appmalu.comun.Energia;
import com.appmalu.videos.Almacen;
import com.appmalu.videos.EstadoVideo;
import com.appmalu.videos.Video;
import com.appmalu.videos.VideoRepository;
import com.appmalu.videos.VideoSubido;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.StringUtils;
import org.springframework.util.unit.DataSize;

/**
 * Recibe videos por partes. Lo recibido es siempre el largo del archivo en disco: si se
 * corta la conexión o se reinicia la app, se sigue desde ahí.
 */
@Service
class SubidaService {

	private static final Logger log = LoggerFactory.getLogger(SubidaService.class);

	private static final Set<String> EXTENSIONES = Set.of("mov", "mp4", "m4v", "webm", "3gp", "mkv");

	/** Original + versión liviana + video final. */
	private static final int ESPACIO_POR_VIDEO = 3;

	private static final int TITULO_MAXIMO = 120;

	private static final Duration ABANDONO = Duration.ofHours(48);

	record Avance(long recibido, long total) {
	}

	private final VideoRepository videos;

	private final Almacen almacen;

	private final ApplicationEventPublisher eventos;

	private final TransactionTemplate tx;

	private final long maximo;

	private final Set<UUID> recibiendo = ConcurrentHashMap.newKeySet();

	SubidaService(VideoRepository videos, Almacen almacen, ApplicationEventPublisher eventos, TransactionTemplate tx,
			@Value("${appmalu.tamano-maximo}") DataSize maximo) {
		this.videos = videos;
		this.almacen = almacen;
		this.eventos = eventos;
		this.tx = tx;
		this.maximo = maximo.toBytes();
	}

	/** @param titulo el que le puso ella; vacío para usar el nombre del archivo */
	UUID crear(String titulo, String nombre, String tipo, long tamano) throws IOException {
		if (tamano <= 0) {
			throw new SubidaException(HttpStatus.BAD_REQUEST, "El archivo está vacío.");
		}
		if (tamano > maximo) {
			throw new SubidaException(HttpStatus.CONTENT_TOO_LARGE, "El video pesa más de lo permitido.");
		}
		String extension = StringUtils.getFilenameExtension(nombre);
		extension = extension == null ? "" : extension.toLowerCase(Locale.ROOT);
		if (!EXTENSIONES.contains(extension)) {
			if (!tipo.startsWith("video/")) {
				throw new SubidaException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "El archivo no es un video.");
			}
			extension = "video";
		}
		if (almacen.espacioLibre() < tamano * ESPACIO_POR_VIDEO) {
			throw new SubidaException(HttpStatus.INSUFFICIENT_STORAGE,
					"No hay espacio suficiente en la computadora. Borrá videos viejos y probá de nuevo.");
		}
		UUID id = UUID.randomUUID();
		titulo = titulo.strip().replaceAll("\\s+", " ");
		if (titulo.isEmpty()) {
			titulo = StringUtils.stripFilenameExtension(StringUtils.getFilename(nombre)).strip();
		}
		titulo = titulo.substring(0, Math.min(titulo.length(), TITULO_MAXIMO));
		videos.crear(id, titulo.isEmpty() ? "Video" : titulo, almacen.rutaOriginal(id, extension), tamano);
		return id;
	}

	Avance avance(UUID id) throws IOException {
		Video video = buscar(id);
		if (video.estado() != EstadoVideo.SUBIENDO) {
			return new Avance(video.tamano(), video.tamano());
		}
		long recibido = almacen.tamano(video.archivo());
		// Por si la app se cerró justo después de recibir el último byte.
		terminarSiEstaCompleto(video, recibido);
		return new Avance(recibido, video.tamano());
	}

	/** Agrega una parte. Si se corta a la mitad, lo que llegó queda guardado. */
	long recibir(UUID id, long desde, InputStream datos) throws IOException {
		if (!recibiendo.add(id)) {
			// La conexión anterior se cortó y todavía no venció: el navegador reintenta solo.
			throw new SubidaException(HttpStatus.LOCKED, "Todavía se está recibiendo la parte anterior.");
		}
		try {
			Energia.mantenerDespierta();
			Video video = buscar(id);
			if (video.estado() != EstadoVideo.SUBIENDO || desde != almacen.tamano(video.archivo())) {
				throw new SubidaException(HttpStatus.CONFLICT, "La parte no continúa lo recibido.");
			}
			long recibido = agregar(almacen.resolver(video.archivo()), desde, video.tamano(), datos);
			terminarSiEstaCompleto(video, recibido);
			return recibido;
		}
		finally {
			recibiendo.remove(id);
		}
	}

	private static long agregar(Path destino, long desde, long total, InputStream datos) throws IOException {
		Files.createDirectories(destino.getParent());
		byte[] bloque = new byte[64 * 1024];
		long recibido = desde;
		try (FileChannel canal = FileChannel.open(destino, StandardOpenOption.CREATE, StandardOpenOption.APPEND)) {
			int leido;
			while (recibido < total
					&& (leido = datos.read(bloque, 0, (int) Math.min(bloque.length, total - recibido))) != -1) {
				ByteBuffer parte = ByteBuffer.wrap(bloque, 0, leido);
				while (parte.hasRemaining()) {
					canal.write(parte);
				}
				recibido += leido;
			}
			// Antes de confirmar la parte, que esté de verdad en el disco.
			canal.force(true);
		}
		return recibido;
	}

	private void terminarSiEstaCompleto(Video video, long recibido) {
		if (recibido != video.tamano()) {
			return;
		}
		tx.executeWithoutResult((t) -> {
			if (videos.cambiarEstado(video.id(), EstadoVideo.SUBIENDO, EstadoVideo.SUBIDO)) {
				eventos.publishEvent(new VideoSubido(video.id()));
				log.info("Video {} recibido completo ({} bytes)", video.id(), recibido);
			}
		});
	}

	private Video buscar(UUID id) {
		return videos.buscar(id)
			.filter((v) -> v.archivo() != null)
			.orElseThrow(() -> new SubidaException(HttpStatus.NOT_FOUND, "Esa subida ya no existe."));
	}

	@Scheduled(initialDelay = 1, fixedDelay = 60, timeUnit = TimeUnit.MINUTES)
	void limpiarAbandonadas() throws IOException {
		Instant limite = Instant.now().minus(ABANDONO);
		for (Video v : videos.listar(EstadoVideo.SUBIENDO)) {
			if (v.archivo() == null || recibiendo.contains(v.id())) {
				continue;
			}
			if (almacen.ultimoCambio(v.archivo()).orElse(v.creadoEn()).isBefore(limite)) {
				videos.borrar(v.id());
				almacen.borrar(v.id());
				log.info("Subida abandonada {} borrada", v.id());
			}
		}
	}

}
