package com.appmalu.uploads;

import org.springframework.http.HttpStatus;

/** El mensaje se le muestra tal cual a la usuaria. */
class SubidaException extends RuntimeException {

	private final HttpStatus estado;

	SubidaException(HttpStatus estado, String mensaje) {
		super(mensaje);
		this.estado = estado;
	}

	HttpStatus estado() {
		return estado;
	}

}
