package com.appmalu.edicion;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * Una imagen encima del video.
 *
 * @param nombre el del archivo en resources/stickers, sin la extensión
 * @param ini cuándo aparece, en segundos del original: si cambia el ritmo, sigue en la misma palabra
 * @param dura cuánto se ve, en segundos del video final
 * @param x centro, de 0 (izquierda) a 1
 * @param y centro, de 0 (arriba) a 1
 * @param tamano ancho respecto del ancho del video
 */
record Sticker(@NotNull @Pattern(regexp = "[a-z0-9-]{1,40}") String nombre,
		@DecimalMin("0") double ini,
		@DecimalMin("0.5") @DecimalMax("15") double dura,
		@DecimalMin("0") @DecimalMax("1") double x,
		@DecimalMin("0") @DecimalMax("1") double y,
		@DecimalMin("0.1") @DecimalMax("0.7") double tamano) {

	/** Desde la raíz de los recursos. */
	String recurso() {
		return "/stickers/" + nombre + ".png";
	}

}
