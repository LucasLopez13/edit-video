package com.appmalu.edicion;

import java.util.ArrayList;
import java.util.List;

import com.appmalu.transcripcion.Palabra;

/** Qué partes del original quedan. Se cuenta en cuadros para que imagen y sonido corten igual. */
record Cortes(List<Tramo> tramos) {

	static final int FPS = 30;

	/** Cuadros del original, sin incluir el último. */
	record Tramo(int ini, int fin) {
	}

	static Cortes calcular(List<Palabra> palabras, double duracion, Ritmo ritmo) {
		int total = (int) Math.floor(duracion * FPS);
		List<Tramo> tramos = new ArrayList<>();
		double finAnterior = Double.NEGATIVE_INFINITY;
		for (Palabra p : palabras) {
			int ini = Math.max(0, (int) Math.floor((p.inicio() - ritmo.antes) * FPS));
			int fin = Math.min(total, (int) Math.ceil((p.fin() + ritmo.despues) * FPS));
			Tramo ultimo = tramos.isEmpty() ? null : tramos.getLast();
			if (ultimo != null && (p.inicio() - finAnterior < ritmo.pausa || ini <= ultimo.fin())) {
				tramos.set(tramos.size() - 1, new Tramo(ultimo.ini(), Math.max(ultimo.fin(), fin)));
			}
			else if (fin > ini) {
				tramos.add(new Tramo(ini, fin));
			}
			finAnterior = Math.max(finAnterior, p.fin());
		}
		return new Cortes(List.copyOf(tramos));
	}

	/** Del tiempo original al del video final, en segundos. Lo que cae en un corte va al borde. */
	double remapear(double t) {
		double cuadro = t * FPS;
		double acumulado = 0;
		for (Tramo s : tramos) {
			if (cuadro < s.ini()) {
				break;
			}
			if (cuadro <= s.fin()) {
				return (acumulado + cuadro - s.ini()) / FPS;
			}
			acumulado += s.fin() - s.ini();
		}
		return acumulado / FPS;
	}

	/** Del video final, en segundos. */
	double duracion() {
		return tramos.stream().mapToInt((s) -> s.fin() - s.ini()).sum() / (double) FPS;
	}

	/** En qué tramo cae ese momento del original. */
	int tramoDe(double t) {
		for (int i = tramos.size() - 1; i >= 0; i--) {
			if (t * FPS >= tramos.get(i).ini()) {
				return i;
			}
		}
		return 0;
	}

}
