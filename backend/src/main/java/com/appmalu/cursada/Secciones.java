package com.appmalu.cursada;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** Divide un material en partes que se puedan buscar y citar. */
final class Secciones {

	/** Tamaño buscado de cada parte, en palabras. */
	private static final int BLOQUE = 800;

	/** Una sección más larga se divide. */
	private static final int MAXIMO = 1200;

	private static final Pattern TITULO = Pattern.compile(
			"(unidad|m[oó]dulo|cap[ií]tulo|eje|bloque|parte)\\s+(tem[aá]tic[ao]\\s+)?(n[°ºo.]*\\s*)?(\\d{1,2}|[ivx]{1,5})\\b.{0,100}",
			Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

	private Secciones() {
	}

	static String limpiar(String texto) {
		return texto.replace("\r\n", "\n")
			.replaceAll("[\\p{Cntrl}&&[^\\n\\t]]", "")
			.replaceAll("(\\p{L})-\\n(\\p{Ll})", "$1$2") // Palabras cortadas al final del renglón.
			.replaceAll("[ \\t\\u00a0]+", " ")
			.replaceAll(" ?\\n ?", "\n")
			.replaceAll("\\n{3,}", "\n\n")
			.strip();
	}

	/** @param conPaginas falso si es texto pegado, que llega como una sola página */
	static List<Seccion> dividir(List<String> paginas, boolean conPaginas) {
		List<Renglon> renglones = new ArrayList<>();
		for (int i = 0; i < paginas.size(); i++) {
			for (String r : paginas.get(i).split("\n")) {
				partir(r, conPaginas ? i + 1 : null, renglones);
			}
		}
		boolean conTitulos = renglones.stream().filter(Renglon::esTitulo).count() >= 2;
		List<Seccion> secciones = new ArrayList<>();
		String titulo = conTitulos ? "Introducción" : null;
		List<Renglon> actual = new ArrayList<>();
		for (Renglon r : renglones) {
			if (conTitulos && r.esTitulo()) {
				cerrar(titulo, actual, secciones);
				actual.clear();
				titulo = r.texto().strip();
			}
			actual.add(r);
		}
		cerrar(titulo, actual, secciones);
		return secciones;
	}

	private static void cerrar(String titulo, List<Renglon> renglones, List<Seccion> secciones) {
		int total = renglones.stream().mapToInt(Renglon::palabras).sum();
		if (total == 0) {
			return;
		}
		int bloques = total <= MAXIMO ? 1 : Math.ceilDiv(total, BLOQUE);
		int desde = 0;
		for (int b = 1; b <= bloques && desde < renglones.size(); b++) {
			int hasta = desde;
			int palabras = 0;
			while (hasta < renglones.size() && (b == bloques || palabras < total / bloques)) {
				palabras += renglones.get(hasta++).palabras();
			}
			List<Renglon> parte = renglones.subList(desde, hasta);
			String texto = String.join("\n", parte.stream().map(Renglon::texto).toList()).strip();
			if (!texto.isEmpty()) {
				String nombre = titulo == null ? "Parte " + b : bloques == 1 ? titulo : titulo + " (" + b + ")";
				secciones.add(new Seccion(nombre, parte.getFirst().pagina(), texto));
			}
			desde = hasta;
		}
	}

	/** Un texto pegado puede venir en un solo renglón larguísimo. */
	private static void partir(String renglon, Integer pagina, List<Renglon> salida) {
		String[] palabras = renglon.split(" ");
		if (palabras.length <= BLOQUE / 4) {
			salida.add(new Renglon(renglon, pagina));
			return;
		}
		for (int i = 0; i < palabras.length; i += BLOQUE / 4) {
			salida.add(new Renglon(String.join(" ", List.of(palabras).subList(i, Math.min(i + BLOQUE / 4, palabras.length))),
					pagina));
		}
	}

	private record Renglon(String texto, Integer pagina) {

		int palabras() {
			return texto.isBlank() ? 0 : texto.strip().split("\\s+").length;
		}

		boolean esTitulo() {
			return TITULO.matcher(texto.strip()).matches();
		}

	}

}
