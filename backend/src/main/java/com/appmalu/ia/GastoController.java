package com.appmalu.ia;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class GastoController {

	/** En dólares. */
	record Gasto(double mes, double tope) {
	}

	private final GastoRepository gastos;

	private final double tope;

	GastoController(GastoRepository gastos, @Value("${appmalu.anthropic.tope-mensual}") double tope) {
		this.gastos = gastos;
		this.tope = tope;
	}

	@GetMapping("/api/gasto")
	Gasto ver() {
		return new Gasto(gastos.delMes(), tope);
	}

}
