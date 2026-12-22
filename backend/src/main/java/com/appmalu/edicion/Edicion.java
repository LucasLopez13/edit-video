package com.appmalu.edicion;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/** Lo que ella elige para un video. */
record Edicion(@NotNull Ritmo ritmo, @NotNull Estilo estilo,
		@NotNull @Pattern(regexp = "#[0-9a-f]{6}") String color) {

	static final Edicion INICIAL = new Edicion(Ritmo.NORMAL, Estilo.COLOR, "#ffe500");

}
