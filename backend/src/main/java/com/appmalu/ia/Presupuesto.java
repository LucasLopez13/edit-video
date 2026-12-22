package com.appmalu.ia;

import java.util.Locale;

import com.appmalu.cola.ErrorDefinitivo;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** El tope mensual y el registro de lo gastado. */
@Component
class Presupuesto {

	private final GastoRepository gastos;

	private final double tope;

	Presupuesto(GastoRepository gastos, @Value("${appmalu.ia.tope-mensual}") double tope) {
		this.gastos = gastos;
		this.tope = tope;
	}

	double tope() {
		return tope;
	}

	double delMes() {
		return gastos.delMes();
	}

	/** Antes de gastar: que el pedido entre en lo que queda del mes. */
	void controlar(Precio precio, int letras, int maximoSalida) {
		// Por lo alto: en español hay unas 3 letras por token.
		double costo = precio.costo(letras / 2, maximoSalida);
		if (costo > 0 && gastos.delMes() + costo > tope) {
			throw new ErrorDefinitivo(String.format(Locale.of("es", "AR"),
					"Se llegó al tope de gasto en IA de este mes (USD %.2f). Se puede seguir el mes que viene o subirlo en el archivo .env.",
					tope));
		}
	}

	/** @param entrada tokens comunes, sin contar los de la caché */
	void anotar(String uso, String modelo, Precio precio, int entrada, long escritos, long leidos, int salida) {
		gastos.anotar(uso, modelo, (int) (entrada + escritos + leidos), salida,
				precio.costo(entrada, salida) + precio.costoCache(escritos, leidos));
	}

}
