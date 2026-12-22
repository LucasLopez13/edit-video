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

	/** Cuánto tarda un sticker en entrar y en irse, en segundos. Igual que en StickersEncima.tsx. */
	private static final double ENTRADA = 0.3;

	private static final double SALIDA = 0.12;

	/**
	 * Imagen vertical, a 30 cuadros, cortada, con stickers y con los subtítulos encima. Sale por [v].
	 * Las imágenes de los stickers son las entradas 1 en adelante, en el mismo orden.
	 */
	static String video(Cortes cortes, boolean hdr, List<Sticker> stickers, String subtitulos) {
		return "[0:v:0]fps=" + Cortes.FPS + ":start_time=0,select='" + elegidos(cortes.tramos()) + "',setpts=N/" + Cortes.FPS + "/TB,"
				+ "scale=1080:1920:force_original_aspect_ratio=increase:flags=bicubic,crop=1080:1920,setsar=1"
				+ (hdr ? FFmpeg.HDR_A_SDR : "") + ",format=yuv420p" + stickers(cortes, stickers) + "," + subtitulos + "[v]";
	}

	/** Cada uno se apoya sobre el resultado del anterior. Entra con un rebote y se va achicándose. */
	private static String stickers(Cortes cortes, List<Sticker> stickers) {
		StringBuilder s = new StringBuilder();
		for (int i = 0; i < stickers.size(); i++) {
			Sticker k = stickers.get(i);
			long desde = Math.round(cortes.remapear(k.ini()) * Cortes.FPS);
			long cuadros = Math.max(1, Math.round(k.dura() * Cortes.FPS));
			String paso = "(t-" + desde + "/" + Cortes.FPS + ")";
			String falta = "((" + (desde + cuadros) + "/" + Cortes.FPS + "-t)/" + SALIDA + ")";
			String vuelta = "min(0," + paso + "/" + ENTRADA + "-1)";
			// Se agranda dentro de un cuadro fijo y transparente, para que el centro no se mueva.
			long lado = Math.round(k.tamano() * 1080 * 0.6) * 2;
			s.append(String.format(Locale.ROOT, "[b%1$d];\n"
					+ "[%2$d:v]settb=1/%3$d,loop=loop=%4$d:size=1,setpts=N+%5$d,format=yuva420p,"
					+ "scale=w='2*max(1,round(%6$.1f*min(1+2.70158*pow(%7$s,3)+1.70158*pow(%7$s,2),max(0,%8$s))))'"
					+ ":h=-2:eval=frame:flags=bicubic:out_color_matrix=bt709:out_range=tv,"
					+ "pad=w=%9$d:h=%9$d:x='(ow-iw)/2':y='(oh-ih)/2':color=black@0:eval=frame[s%1$d];\n"
					+ "[b%1$d][s%1$d]overlay=x='%10$.1f-w/2':y='%11$.1f-h/2':eof_action=pass", i, i + 1, Cortes.FPS,
					cuadros - 1, desde, k.tamano() * 540, vuelta, falta, lado, k.x() * 1080, k.y() * 1920));
		}
		return s.toString();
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
