package com.appmalu.edicion;

import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import com.appmalu.comun.FFmpeg;
import com.appmalu.edicion.Cortes.Tramo;

/** Grafos de FFmpeg. Van en un archivo: con muchos cortes no entran en la línea de comandos. */
final class Filtro {

	/** Para que el sonido no haga clic en cada corte, en segundos. */
	private static final double FUNDIDO = 0.012;

	private Filtro() {
	}

	/** Imagen vertical, a 30 cuadros, cortada y con subtítulos. Sale por [v]. */
	static String video(Cortes cortes, boolean hdr, String subtitulos) {
		return "[0:v:0]fps=" + Cortes.FPS + ":start_time=0,select='" + elegidos(cortes.tramos()) + "',setpts=N/" + Cortes.FPS + "/TB,"
				+ "scale=1080:1920:force_original_aspect_ratio=increase:flags=bicubic,crop=1080:1920,setsar=1"
				+ (hdr ? FFmpeg.HDR_A_SDR : "") + ",format=yuv420p," + subtitulos + "[v]";
	}

	/** Suma de a mitades, entre paréntesis: FFmpeg rechaza más de unas 100 sumas seguidas. */
	private static String elegidos(List<Tramo> tramos) {
		if (tramos.size() == 1) {
			return "between(n," + tramos.getFirst().ini() + "," + (tramos.getFirst().fin() - 1) + ")";
		}
		int mitad = tramos.size() / 2;
		return "(" + elegidos(tramos.subList(0, mitad)) + "+" + elegidos(tramos.subList(mitad, tramos.size())) + ")";
	}

	/** Sonido cortado en los mismos lugares, con el volumen que se indique. Sale por [a]. */
	static String audio(Cortes cortes, String volumen) {
		List<Tramo> tramos = cortes.tramos();
		String entradas = nombres("x", tramos.size());
		String ramas = IntStream.range(0, tramos.size()).mapToObj((i) -> {
			double ini = tramos.get(i).ini() / (double) Cortes.FPS;
			double fin = tramos.get(i).fin() / (double) Cortes.FPS;
			return String.format(Locale.ROOT,
					"[x%d]atrim=start=%.6f:end=%.6f,asetpts=PTS-STARTPTS,afade=t=in:d=%.3f,afade=t=out:st=%.6f:d=%.3f[y%d];\n",
					i, ini, fin, FUNDIDO, Math.max(0, fin - ini - FUNDIDO), FUNDIDO, i);
		}).collect(Collectors.joining());
		// apad: si el sonido termina antes que la imagen, el último tramo dura lo mismo igual.
		return "[0:a:0]aresample=48000:async=1:first_pts=0,aformat=channel_layouts=stereo,apad=pad_dur=1,asplit="
				+ tramos.size() + entradas + ";\n" + ramas + nombres("y", tramos.size()) + "concat=n=" + tramos.size()
				+ ":v=0:a=1," + volumen + "[a]";
	}

	private static String nombres(String letra, int cantidad) {
		return IntStream.range(0, cantidad).mapToObj((i) -> "[" + letra + i + "]").collect(Collectors.joining());
	}

}
