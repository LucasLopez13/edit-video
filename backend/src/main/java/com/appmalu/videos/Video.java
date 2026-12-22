package com.appmalu.videos;

import java.time.Instant;
import java.util.UUID;

/**
 * @param archivo ruta del original, relativa a la carpeta de datos
 * @param tamano bytes del original completo
 * @param duracion en segundos; null hasta que se prepara
 * @param progreso porcentaje del paso en curso, si hay uno
 * @param error por qué falló el último paso, si falló
 */
public record Video(UUID id, String titulo, EstadoVideo estado, Instant creadoEn, String archivo, Long tamano,
		Double duracion, Integer progreso, String error) {
}
