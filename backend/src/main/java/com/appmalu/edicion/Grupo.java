package com.appmalu.edicion;

import java.util.ArrayList;
import java.util.List;

import com.appmalu.transcripcion.Palabra;

/**
 * Las palabras que se ven juntas. Los tiempos son del original, en segundos.
 *
 * @param escala menor que 1 si no entra en el ancho
 */
record Grupo(double ini, double fin, double escala, List<Parte> partes) {

	/** La palabra se destaca desde que empieza hasta que empieza la siguiente. */
	record Parte(double ini, String texto) {
	}

	private static final int MAXIMO_PALABRAS = 4;

	/** Lo que entra en una línea dejando libres los costados. */
	static final int MAXIMO_LETRAS = 20;

	private static final double PAUSA = 0.4;

	/** Un hueco más corto que esto, ya sin los silencios, se tapa para que el texto no parpadee. */
	private static final double PARPADEO = 0.5;

	static List<Grupo> armar(List<Palabra> todas, Cortes cortes) {
		List<Palabra> palabras = visibles(todas);
		List<List<Palabra>> grupos = new ArrayList<>();
		int desde = 0;
		for (int i = 0; i < palabras.size(); i++) {
			if (i == palabras.size() - 1 || separa(palabras.get(i), palabras.get(i + 1), cortes)) {
				repartir(palabras.subList(desde, i + 1), grupos);
				desde = i + 1;
			}
		}
		List<Grupo> salida = new ArrayList<>();
		for (int g = 0; g < grupos.size(); g++) {
			List<Palabra> grupo = grupos.get(g);
			double fin = grupo.getLast().fin() + 0.15;
			if (g + 1 < grupos.size()) {
				double siguiente = grupos.get(g + 1).getFirst().inicio();
				if (cortes.remapear(siguiente) - cortes.remapear(grupo.getLast().fin()) < PARPADEO) {
					fin = siguiente;
				}
			}
			int letras = letras(grupo);
			salida.add(new Grupo(grupo.getFirst().inicio(), fin,
					Math.min(1, MAXIMO_LETRAS / (double) letras),
					grupo.stream().map((p) -> new Parte(p.inicio(), p.texto())).toList()));
		}
		return salida;
	}

	/**
	 * Una palabra vacía la sacó ella: se escucha, pero no se escribe. La anterior ocupa su tiempo,
	 * porque puede haber juntado las dos ("23 80" en "2380").
	 */
	private static List<Palabra> visibles(List<Palabra> todas) {
		List<Palabra> visibles = new ArrayList<>();
		for (Palabra p : todas) {
			if (!p.texto().isBlank()) {
				visibles.add(p);
			}
			else if (!visibles.isEmpty() && p.inicio() - visibles.getLast().fin() <= PAUSA) {
				Palabra v = visibles.removeLast();
				visibles.add(new Palabra(v.id(), v.texto(), v.inicio(), p.fin(), v.confianza()));
			}
		}
		return visibles;
	}

	private static boolean separa(Palabra p, Palabra siguiente, Cortes cortes) {
		return p.texto().matches(".*[.?!…][\"”»)]*") || siguiente.inicio() - p.fin() > PAUSA
				|| cortes.tramoDe(p.inicio()) != cortes.tramoDe(siguiente.inicio());
	}

	/** Elige el reparto con menos palabras sueltas y menos comas en el medio. */
	private static void repartir(List<Palabra> frase, List<List<Palabra>> grupos) {
		int n = frase.size();
		int[] costo = new int[n + 1];
		int[] corte = new int[n + 1];
		for (int hasta = 1; hasta <= n; hasta++) {
			costo[hasta] = Integer.MAX_VALUE;
			for (int desde = hasta - 1; desde >= Math.max(0, hasta - MAXIMO_PALABRAS); desde--) {
				List<Palabra> grupo = frase.subList(desde, hasta);
				if (grupo.size() > 1 && letras(grupo) > MAXIMO_LETRAS) {
					break;
				}
				int c = costo[desde] + costo(grupo);
				if (c < costo[hasta]) {
					costo[hasta] = c;
					corte[hasta] = desde;
				}
			}
		}
		List<List<Palabra>> alReves = new ArrayList<>();
		for (int hasta = n; hasta > 0; hasta = corte[hasta]) {
			alReves.add(frase.subList(corte[hasta], hasta));
		}
		grupos.addAll(alReves.reversed());
	}

	private static int costo(List<Palabra> grupo) {
		int porTamano = switch (grupo.size()) {
			case 1 -> 6;
			case 3 -> 0;
			default -> 1;
		};
		long comas = grupo.subList(0, grupo.size() - 1).stream().filter((p) -> p.texto().matches(".*[,;:]")).count();
		return porTamano + 2 * (int) comas;
	}

	private static int letras(List<Palabra> grupo) {
		return grupo.stream().mapToInt((p) -> p.texto().length() + 1).sum() - 1;
	}

}
