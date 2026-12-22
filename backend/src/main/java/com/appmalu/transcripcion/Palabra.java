package com.appmalu.transcripcion;

/** Tiempos en segundos respecto del video original. */
public record Palabra(int id, String texto, double inicio, double fin, double confianza) {
}
