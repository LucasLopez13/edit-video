package com.appmalu.ia;

import java.time.Duration;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import tools.jackson.databind.json.JsonMapper;

/** Elige la IA según IA_PROVEEDOR. */
@Configuration
class IaConfig {

	@Bean
	Ia ia(@Value("${appmalu.ia.proveedor}") String proveedor, Presupuesto presupuesto, JsonMapper json, Environment e) {
		return switch (proveedor.strip().toLowerCase()) {
			case "gemini" -> new Gemini(presupuesto, json, e.getRequiredProperty("appmalu.gemini.url"),
					e.getRequiredProperty("appmalu.gemini.clave").strip(),
					e.getRequiredProperty("appmalu.gemini.pago", Boolean.class),
					e.getRequiredProperty("appmalu.gemini.espera", Duration.class));
			case "claude" -> new Claude(presupuesto, e.getRequiredProperty("appmalu.anthropic.url"),
					e.getRequiredProperty("appmalu.anthropic.clave").strip());
			default -> throw new IllegalStateException("IA_PROVEEDOR tiene que ser gemini o claude, no " + proveedor);
		};
	}

}
