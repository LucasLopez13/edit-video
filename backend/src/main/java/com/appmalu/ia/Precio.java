package com.appmalu.ia;

/**
 * Dólares por millón de tokens, a diciembre de 2026. Haiku cobra más cuando el pedido pasa los 100.000
 * tokens. En Claude, guardar en caché cuesta 1,25 veces la entrada; leer de ahí, casi nada.
 * Fuentes: https://platform.claude.com/docs/en/about-claude/pricing y https://aistudio.google.com/docs/pricing
 */
record Precio(double entrada, double salida, double entradaLarga, double salidaLarga, double lecturaCache) {

	static final Precio GRATIS = new Precio(0, 0, 0, 0, 0);

	static final Precio HAIKU = new Precio(0.10, 0.50, 0.50, 2.50, 0.01);

	static final Precio SONNET = new Precio(2, 10, 2, 10, 0.10);

	/** El que rige desde enero de 2027; hasta entonces cuesta la mitad. */
	static final Precio GEMINI_FLASH = new Precio(1.50, 7.50, 1.50, 7.50, 0.15);

	static final Precio GEMINI_LITE = new Precio(0.30, 2.50, 0.30, 2.50, 0.03);

	private static final int LARGO = 100_000;

	double costo(int tokensEntrada, int tokensSalida) {
		boolean largo = tokensEntrada > LARGO;
		return (tokensEntrada * (largo ? entradaLarga : entrada) + tokensSalida * (largo ? salidaLarga : salida)) / 1e6;
	}

	/** Lo que suma la caché, aparte de la entrada y la salida comunes. */
	double costoCache(long escritos, long leidos) {
		return (escritos * entrada * 1.25 + leidos * lecturaCache) / 1e6;
	}

}
