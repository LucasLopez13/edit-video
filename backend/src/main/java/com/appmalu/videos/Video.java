package com.appmalu.videos;

import java.time.Instant;
import java.util.UUID;

/**
 * @param archivo ruta del original, relativa a la carpeta de datos
 * @param tamano bytes del original completo
 */
public record Video(UUID id, String titulo, EstadoVideo estado, Instant creadoEn, String archivo, Long tamano) {
}
