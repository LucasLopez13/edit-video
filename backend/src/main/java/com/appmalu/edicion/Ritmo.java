package com.appmalu.edicion;

/** Cuánto silencio se deja. Los tiempos van en segundos. */
enum Ritmo {

	SUAVE(0.9, 0.15, 0.25), NORMAL(0.6, 0.1, 0.18), AGIL(0.35, 0.06, 0.12);

	/** Una pausa más corta que esto no se corta. */
	final double pausa;

	/** Aire que se deja antes y después de la voz. */
	final double antes;

	final double despues;

	Ritmo(double pausa, double antes, double despues) {
		this.pausa = pausa;
		this.antes = antes;
		this.despues = despues;
	}

}
