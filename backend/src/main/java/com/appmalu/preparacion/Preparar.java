package com.appmalu.preparacion;

import java.io.IOException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.IntConsumer;

import com.appmalu.cola.ErrorDefinitivo;
import com.appmalu.cola.Paso;
import com.appmalu.cola.TipoJob;
import com.appmalu.comun.FFmpeg;
import com.appmalu.videos.Almacen;
import com.appmalu.videos.EstadoVideo;
import com.appmalu.videos.Video;
import com.appmalu.videos.VideoRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Revisa el original y genera la versión liviana para el navegador y el audio para transcribir. */
@Component
class Preparar implements Paso {

	private static final Set<String> CURVAS_HDR = Set.of("arib-std-b67", "smpte2084");

	private static final String A_SDR = ",zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,"
			+ "tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv";

	private final FFmpeg ffmpeg;

	private final Almacen almacen;

	private final VideoRepository videos;

	private final JsonMapper json;

	private final Duration maxima;

	Preparar(FFmpeg ffmpeg, Almacen almacen, VideoRepository videos, JsonMapper json,
			@Value("${appmalu.duracion-maxima}") Duration maxima) {
		this.ffmpeg = ffmpeg;
		this.almacen = almacen;
		this.videos = videos;
		this.json = json;
		this.maxima = maxima;
	}

	@Override
	public TipoJob tipo() {
		return TipoJob.PREPARAR;
	}

	@Override
	public EstadoVideo durante() {
		return EstadoVideo.PREPARANDO;
	}

	@Override
	public EstadoVideo alTerminar() {
		return EstadoVideo.TRANSCRIBIENDO;
	}

	@Override
	public TipoJob siguiente() {
		return TipoJob.TRANSCRIBIR;
	}

	@Override
	public void ejecutar(Video video, IntConsumer progreso) throws Exception {
		Path original = almacen.resolver(video.archivo());
		if (!Files.exists(original)) {
			throw new ErrorDefinitivo("No se encontró el archivo del video. Subilo de nuevo.");
		}
		Datos datos = revisar(original);
		videos.guardarDatos(video.id(), datos.duracion(), json.writeValueAsString(datos.metadatos()));
		if (almacen.espacioLibre() < video.tamano()) {
			throw new ErrorDefinitivo("No hay espacio suficiente en la computadora. Borrá videos viejos y probá de nuevo.");
		}

		Path carpeta = original.getParent();
		borrarTemporales(carpeta);
		// Nombre único: si la app se cerró de golpe, puede quedar un ffmpeg anterior escribiendo.
		String temporal = "tmp-" + UUID.randomUUID();
		String proxy = temporal + ".mp4";
		String audio = temporal + ".flac";
		try {
			ffmpeg.convertir(List.of(
					"-i", original.getFileName().toString(),
					// Versión liviana. El tiempo 0 es el mismo que en el audio y en el render final.
					"-map", "0:v:0", "-map", "0:a:0",
					"-vf", "fps=30:start_time=0,scale=540:960:force_original_aspect_ratio=increase,crop=540:960,setsar=1"
							+ (datos.hdr() ? A_SDR : "") + ",format=yuv420p",
					// Un cuadro clave por segundo, para saltar rápido entre tramos.
					"-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-g", "30",
					"-af", "aresample=48000:async=1:first_pts=0", "-ac", "2", "-c:a", "aac", "-b:a", "96k",
					"-map_metadata", "-1", "-movflags", "+faststart", proxy,
					// Audio para transcribir
					"-map", "0:a:0", "-af", "aresample=16000:async=1:first_pts=0", "-ac", "1", audio),
					carpeta, datos.duracion(), progreso);
			Files.move(carpeta.resolve(audio), carpeta.resolve(Almacen.AUDIO), StandardCopyOption.REPLACE_EXISTING);
			Files.move(carpeta.resolve(proxy), carpeta.resolve(Almacen.PROXY), StandardCopyOption.REPLACE_EXISTING);
		}
		catch (FFmpeg.NoInstalado e) {
			throw sinFfmpeg();
		}
		finally {
			Files.deleteIfExists(carpeta.resolve(proxy));
			Files.deleteIfExists(carpeta.resolve(audio));
		}
	}

	record Datos(double duracion, boolean hdr, Map<String, Object> metadatos) {
	}

	private Datos revisar(Path original) throws IOException, InterruptedException {
		JsonNode info;
		try {
			info = json.readTree(ffmpeg.analizar(original));
		}
		catch (FFmpeg.NoInstalado e) {
			throw sinFfmpeg();
		}
		catch (FFmpeg.Fallo e) {
			throw new ErrorDefinitivo("No se pudo leer el video. Puede estar dañado: probá subirlo de nuevo.");
		}
		JsonNode video = null;
		boolean audio = false;
		for (JsonNode s : info.path("streams")) {
			String tipo = s.path("codec_type").asString("");
			// Una carátula cuenta como video, pero no lo es.
			if (tipo.equals("video") && video == null && s.path("disposition").path("attached_pic").asInt(0) == 0) {
				video = s;
			}
			audio |= tipo.equals("audio");
		}
		double duracion = info.path("format").path("duration").asDouble(0);
		if (video == null || duracion <= 0) {
			throw new ErrorDefinitivo("El archivo no tiene video.");
		}
		if (!audio) {
			throw new ErrorDefinitivo("El video no tiene sonido, así que no hay nada para subtitular.");
		}
		if (duracion > maxima.toSeconds() + 1) {
			throw new ErrorDefinitivo("El video dura más de %d minutos.".formatted(maxima.toMinutes()));
		}
		String curva = video.path("color_transfer").asString("");
		boolean hdr = CURVAS_HDR.contains(curva);
		return new Datos(duracion, hdr, Map.of(
				"codec", video.path("codec_name").asString(""),
				"ancho", video.path("width").asInt(0),
				"alto", video.path("height").asInt(0),
				"fps", video.path("avg_frame_rate").asString(""),
				"rotacion", rotacion(video),
				"color", curva,
				"hdr", hdr));
	}

	private static int rotacion(JsonNode video) {
		for (JsonNode d : video.path("side_data_list")) {
			if (d.has("rotation")) {
				return d.path("rotation").asInt(0);
			}
		}
		return 0;
	}

	private static ErrorDefinitivo sinFfmpeg() {
		return new ErrorDefinitivo("Falta FFmpeg en la computadora. Instalalo como dice el README y probá de nuevo.");
	}

	private static void borrarTemporales(Path carpeta) throws IOException {
		try (DirectoryStream<Path> viejos = Files.newDirectoryStream(carpeta, "tmp-*")) {
			for (Path v : viejos) {
				try {
					Files.deleteIfExists(v);
				}
				catch (IOException e) {
					// Lo tiene abierto un ffmpeg anterior: se borra en la próxima.
				}
			}
		}
	}

}
