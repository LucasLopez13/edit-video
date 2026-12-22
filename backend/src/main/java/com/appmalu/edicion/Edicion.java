package com.appmalu.edicion;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Lo que ella elige para un video. */
record Edicion(@NotNull Ritmo ritmo, @NotNull Estilo estilo,
		@NotNull @Pattern(regexp = "#[0-9a-f]{6}") String color,
		@Size(max = 20) List<@NotNull @Valid Sticker> stickers) {

	static final Edicion INICIAL = new Edicion(Ritmo.NORMAL, Estilo.COLOR, "#ffe500", List.of());

	Edicion {
		stickers = stickers == null ? List.of() : stickers;
	}

}
