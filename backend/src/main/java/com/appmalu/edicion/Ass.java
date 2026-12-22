package com.appmalu.edicion;

import java.util.List;
import java.util.Locale;

import com.appmalu.edicion.Grupo.Parte;

/**
 * Subtítulos en formato ASS: un evento por palabra, con el grupo completo y esa palabra
 * destacada. Las medidas tienen que coincidir con las de Subtitulo.tsx, que dibuja la vista previa.
 */
final class Ass {

	/**
	 * Letra de 88 px. ASS mide el alto de línea completo, que en esta fuente es 1,293 veces la letra.
	 */
	private static final double TAMANO = 88 * 1.293;

	/** Violeta casi negro, en orden azul-verde-rojo. */
	private static final String TRAZO = "501822";

	private Ass() {
	}

	static String generar(List<Grupo> grupos, Cortes cortes, Estilo estilo, String color) {
		String marca = color.substring(5, 7) + color.substring(3, 5) + color.substring(1, 3);
		StringBuilder s = new StringBuilder("""
				[Script Info]
				ScriptType: v4.00+
				PlayResX: 1080
				PlayResY: 1920
				WrapStyle: 2
				ScaledBorderAndShadow: yes

				[V4+ Styles]
				Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
				""");
		boolean caja = estilo == Estilo.CAJA;
		s.append(estilo("Base", "FFFFFF", caja ? "30" + TRAZO : "00" + TRAZO, caja ? 4 : 1, caja ? 0 : 7, caja ? 26 : 0));
		if (estilo == Estilo.MARCADOR) {
			s.append(estilo("Activa", TRAZO, "00" + marca, 3, 8, 0));
		}
		s.append("""

				[Events]
				Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
				""");
		String antes = estilo == Estilo.MARCADOR ? "{\\rActiva%s}" : "{\\c&H" + marca + "&%s}";
		String despues = estilo == Estilo.MARCADOR ? "{\\rBase%s}" : "{\\c&HFFFFFF&%s}";
		for (Grupo g : grupos) {
			String escala = g.escala() < 1
					? String.format(Locale.ROOT, "\\fscx%1$.0f\\fscy%1$.0f", g.escala() * 100) : "";
			for (int i = 0; i < g.partes().size(); i++) {
				double ini = cortes.remapear(g.partes().get(i).ini());
				double fin = cortes.remapear(i + 1 < g.partes().size() ? g.partes().get(i + 1).ini() : g.fin());
				if (centesimas(fin) <= centesimas(ini)) {
					continue;
				}
				s.append("Dialogue: 0,").append(tiempo(ini)).append(',').append(tiempo(fin))
					.append(",Base,,0,0,0,,{\\an5\\pos(540,1300)").append(escala).append('}');
				for (int j = 0; j < g.partes().size(); j++) {
					Parte p = g.partes().get(j);
					s.append(j > 0 ? " " : "");
					s.append(j == i ? antes.formatted(escala) + limpiar(p.texto()) + despues.formatted(escala)
							: limpiar(p.texto()));
				}
				s.append('\n');
			}
		}
		return s.toString();
	}

	private static String estilo(String nombre, String letra, String fondo, int borde, int ancho, int sombra) {
		return String.format(Locale.ROOT,
				"Style: %s,Malu Subtitulos,%.1f,&H00%s,&H00FFFFFF,&H%s,&H%s,0,0,0,0,100,100,0,0,%d,%d,%d,5,0,0,0,1%n",
				nombre, TAMANO, letra, fondo, fondo, borde, ancho, sombra);
	}

	/** Las llaves y la barra invertida son órdenes para el formato. */
	private static String limpiar(String texto) {
		return texto.replaceAll("[{}\\\\]", "").replaceAll("\\s+", " ").strip();
	}

	private static long centesimas(double s) {
		return Math.max(0, Math.round(s * 100));
	}

	private static String tiempo(double s) {
		long c = centesimas(s);
		return "%d:%02d:%02d.%02d".formatted(c / 360_000, c / 6_000 % 60, c / 100 % 60, c % 100);
	}

}
