package com.appmalu.videos;

import java.time.Instant;
import java.util.UUID;

public record Video(UUID id, String titulo, EstadoVideo estado, Instant creadoEn) {
}
