package com.appmalu.ia;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class IaController {

	/** En dólares. */
	record Gasto(double mes, double tope) {
	}

	/** @param compartida si esa empresa puede usar lo que se manda para mejorar sus productos */
	record Datos(String empresa, boolean compartida) {
	}

	private final Presupuesto presupuesto;

	private final Ia ia;

	IaController(Presupuesto presupuesto, Ia ia) {
		this.presupuesto = presupuesto;
		this.ia = ia;
	}

	@GetMapping("/api/gasto")
	Gasto gasto() {
		return new Gasto(presupuesto.delMes(), presupuesto.tope());
	}

	/** Adónde va lo que ella escribe, para avisarle. */
	@GetMapping("/api/ia")
	Datos datos() {
		return new Datos(ia.empresa(), ia.compartida());
	}

}
