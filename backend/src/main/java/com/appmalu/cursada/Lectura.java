package com.appmalu.cursada;

import java.util.List;

/** Lo que la IA sacó de un material. */
record Lectura(String resumen, List<Unidad> unidades, List<Idea> ideas, List<Termino> terminos) {

	record Unidad(String titulo, String resumen, List<String> temas) {
	}

	record Idea(String titulo, String angulo, String descripcion, String unidad) {
	}

	record Termino(String termino, String categoria) {
	}

}
