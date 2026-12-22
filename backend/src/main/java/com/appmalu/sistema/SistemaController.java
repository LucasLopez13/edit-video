package com.appmalu.sistema;

import java.io.IOException;

import com.appmalu.videos.Almacen;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.util.unit.DataSize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Lo que ella tiene que saber de la computadora. */
@RestController
class SistemaController {

	/** @param espacioLibre bytes */
	record Sistema(long espacioLibre, boolean pocoEspacio, boolean copiaFallo) {
	}

	private final Almacen almacen;

	private final Copias copias;

	private final long minimo;

	SistemaController(Almacen almacen, Copias copias, @Value("${appmalu.espacio-minimo}") DataSize minimo) {
		this.almacen = almacen;
		this.copias = copias;
		this.minimo = minimo.toBytes();
	}

	@GetMapping("/api/sistema")
	Sistema ver() throws IOException {
		long libre = almacen.espacioLibre();
		return new Sistema(libre, libre < minimo, copias.fallo());
	}

}
