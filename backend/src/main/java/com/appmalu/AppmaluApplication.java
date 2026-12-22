package com.appmalu;

import java.util.TimeZone;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class AppmaluApplication {

	static {
		// Java en Windows informa "America/Buenos_Aires", un nombre viejo que PostgreSQL
		// puede rechazar al conectar. Va en un bloque estático para que valga también en los tests.
		TimeZone.setDefault(TimeZone.getTimeZone("America/Argentina/Buenos_Aires"));
	}

	public static void main(String[] args) {
		SpringApplication.run(AppmaluApplication.class, args);
	}

}
