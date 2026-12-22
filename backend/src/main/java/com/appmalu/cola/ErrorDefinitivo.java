package com.appmalu.cola;

/** No tiene sentido reintentar solo. El mensaje se le muestra tal cual a la usuaria. */
public class ErrorDefinitivo extends RuntimeException {

	public ErrorDefinitivo(String mensaje) {
		super(mensaje);
	}

}
