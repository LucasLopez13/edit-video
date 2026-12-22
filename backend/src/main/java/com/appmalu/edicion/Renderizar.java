package com.appmalu.edicion;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.function.IntConsumer;

import com.appmalu.cola.ErrorDefinitivo;
import com.appmalu.cola.Paso;
import com.appmalu.cola.TipoJob;
import com.appmalu.comun.FFmpeg;
import com.appmalu.transcripcion.Palabra;
import com.appmalu.transcripcion.TranscripcionRepository;
import com.appmalu.videos.Almacen;
import com.appmalu.videos.EstadoVideo;
import com.appmalu.videos.Video;
import com.appmalu.videos.VideoRepository;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Arma el video final, en una sola pasada desde el original. */
@Component
class Renderizar implements Paso {

	private static final String FUENTE = "MaluSubtitulos.ttf";

	/** Volumen habitual en redes. */
	private static final String VOLUMEN = "loudnorm=I=-14:TP=-1.5:LRA=11";

	private final FFmpeg ffmpeg;

	private final Almacen almacen;

	private final VideoRepository videos;

	private final TranscripcionRepository transcripciones;

	private final EdicionRepository ediciones;

	private final JsonMapper json;

	Renderizar(FFmpeg ffmpeg, Almacen almacen, VideoRepository videos, TranscripcionRepository transcripciones,
			EdicionRepository ediciones, JsonMapper json) {
		this.ffmpeg = ffmpeg;
		this.almacen = almacen;
		this.videos = videos;
		this.transcripciones = transcripciones;
		this.ediciones = ediciones;
		this.json = json;
	}

	@Override
	public TipoJob tipo() {
		return TipoJob.RENDERIZAR;
	}

	@Override
	public EstadoVideo durante() {
		return EstadoVideo.RENDERIZANDO;
	}

	@Override
	public EstadoVideo alTerminar() {
		return EstadoVideo.TERMINADO;
	}

	/** Lo que ella corrigió sigue estando: puede cambiar algo y volver a armarlo. */
	@Override
	public EstadoVideo alFallar() {
		return EstadoVideo.LISTO_PARA_REVISAR;
	}

	@Override
	public TipoJob siguiente() {
		return null;
	}

	@Override
	public void ejecutar(Video video, IntConsumer progreso) throws Exception {
		Path original = almacen.resolver(video.archivo());
		if (!Files.exists(original)) {
			throw new ErrorDefinitivo("Ya no está el video original, así que no se puede volver a armar.");
		}
		if (almacen.espacioLibre() < video.tamano()) {
			throw new ErrorDefinitivo("No hay espacio suficiente en la computadora. Borrá videos viejos y probá de nuevo.");
		}
		List<Palabra> palabras = transcripciones.buscar(video.id()).orElseThrow();
		Edicion edicion = ediciones.buscar(video.id());
		Cortes cortes = Cortes.calcular(palabras, video.duracion(), edicion.ritmo());
		if (cortes.tramos().isEmpty()) {
			throw new ErrorDefinitivo("No quedó nada para mostrar en el video.");
		}

		Path carpeta = original.getParent();
		almacen.borrarTemporales(carpeta);
		copiar("/fuentes/" + FUENTE, carpeta.resolve("../../fuentes"));
		List<String> argumentos = new ArrayList<>(List.of("-i", original.getFileName().toString()));
		for (Sticker s : edicion.stickers()) {
			copiar(s.recurso(), carpeta.resolve("../../stickers"));
			argumentos.addAll(List.of("-i", "../../stickers/" + s.nombre() + ".png"));
		}
		String temporal = "tmp-" + UUID.randomUUID();
		String subtitulos = temporal + ".ass";
		String filtro = temporal + ".txt";
		String salida = temporal + ".mp4";
		String entrada = original.getFileName().toString();
		try {
			Files.writeString(carpeta.resolve(subtitulos),
					Ass.generar(Grupo.armar(palabras, cortes), cortes, edicion.estilo(), edicion.color()));

			// Primero se mide el volumen, para después llevarlo justo adonde tiene que estar.
			Files.writeString(carpeta.resolve(filtro), Filtro.audio(cortes, VOLUMEN + ":print_format=json"));
			String volumen = volumen(ffmpeg.medir(
					List.of("-i", entrada, "-/filter_complex", filtro, "-map", "[a]", "-f", "null", "-"), carpeta));

			// Los dos puntos y las barras de una ruta de Windows rompen el filtro: todo es relativo.
			Files.writeString(carpeta.resolve(filtro),
					Filtro.video(cortes, videos.esHdr(video.id()), edicion.stickers(),
							"ass=" + subtitulos + ":fontsdir=../../fuentes")
							+ ";\n" + Filtro.audio(cortes, volumen));
			argumentos.addAll(List.of("-/filter_complex", filtro, "-map", "[v]", "-map", "[a]",
					"-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
					"-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
					"-c:a", "aac", "-b:a", "192k", "-ar", "48000",
					"-map_metadata", "-1", "-movflags", "+faststart", salida));
			ffmpeg.convertir(argumentos, carpeta, cortes.duracion(), progreso);
			Files.move(carpeta.resolve(salida), carpeta.resolve(Almacen.FINAL), StandardCopyOption.REPLACE_EXISTING);
		}
		catch (FFmpeg.NoInstalado e) {
			throw new ErrorDefinitivo(FFmpeg.FALTA);
		}
		finally {
			almacen.borrarTemporales(carpeta);
		}
	}

	private String volumen(String salida) {
		JsonNode m = json.readTree(salida.substring(salida.lastIndexOf('{'), salida.lastIndexOf('}') + 1));
		if (m.path("input_i").asString("").contains("inf")) {
			return "anull"; // Silencio: no hay volumen que ajustar.
		}
		return VOLUMEN + ":linear=true:measured_I=" + m.path("input_i").asString() + ":measured_TP="
				+ m.path("input_tp").asString() + ":measured_LRA=" + m.path("input_lra").asString()
				+ ":measured_thresh=" + m.path("input_thresh").asString() + ":offset="
				+ m.path("target_offset").asString() + ",aresample=48000";
	}

	/** Deja un recurso de la app en una carpeta del disco, para que FFmpeg lo pueda abrir. */
	private static void copiar(String recurso, Path carpeta) throws IOException {
		Path destino = carpeta.normalize().resolve(recurso.substring(recurso.lastIndexOf('/') + 1));
		if (Files.exists(destino)) {
			return;
		}
		Files.createDirectories(destino.getParent());
		try (InputStream origen = Renderizar.class.getResourceAsStream(recurso)) {
			Files.copy(origen, destino, StandardCopyOption.REPLACE_EXISTING);
		}
	}

}
