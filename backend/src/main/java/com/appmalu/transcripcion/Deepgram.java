package com.appmalu.transcripcion;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import com.appmalu.cola.ErrorDefinitivo;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Component
class Deepgram implements Transcriptor {

	/**
	 * numerals: "157" en vez de "ciento cincuenta y siete". mip_opt_out: el audio no se usa para
	 * entrenar y se conserva solo mientras se procesa.
	 */
	private static final String OPCIONES = "?model=nova-3&language=es-419&punctuate=true&numerals=true&mip_opt_out=true";

	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(20)).build();

	private final JsonMapper json;

	private final String url;

	private final String clave;

	Deepgram(JsonMapper json, @Value("${appmalu.deepgram.url}") String url,
			@Value("${appmalu.deepgram.clave}") String clave) {
		this.json = json;
		this.url = url;
		this.clave = clave.strip();
	}

	@Override
	public String nombre() {
		return "deepgram/nova-3";
	}

	@Override
	public List<Palabra> transcribir(Path audio, List<String> terminos) throws IOException, InterruptedException {
		if (clave.isEmpty()) {
			throw new ErrorDefinitivo("Falta la clave de Deepgram en la configuración (.env).");
		}
		StringBuilder consulta = new StringBuilder(url).append(OPCIONES);
		terminos.forEach((t) -> consulta.append("&keyterm=").append(URLEncoder.encode(t, StandardCharsets.UTF_8)));
		HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create(consulta.toString()))
			.timeout(Duration.ofMinutes(5))
			.header("Authorization", "Token " + clave)
			.header("Content-Type", "audio/flac")
			.POST(HttpRequest.BodyPublishers.ofFile(audio))
			.build(), HttpResponse.BodyHandlers.ofString());
		switch (r.statusCode()) {
			case 200 -> {
			}
			case 401, 403 -> throw new ErrorDefinitivo("Deepgram rechazó la clave. Revisala en el archivo .env.");
			case 402 -> throw new ErrorDefinitivo("Se terminó el crédito de Deepgram.");
			default -> throw new IOException("Deepgram respondió " + r.statusCode() + ": "
					+ r.body().substring(0, Math.min(500, r.body().length())));
		}
		List<Palabra> palabras = new ArrayList<>();
		for (JsonNode p : json.readTree(r.body())
			.path("results").path("channels").path(0).path("alternatives").path(0).path("words")) {
			palabras.add(new Palabra(palabras.size(), p.path("punctuated_word").asString(p.path("word").asString("")),
					p.path("start").asDouble(0), p.path("end").asDouble(0), p.path("confidence").asDouble(0)));
		}
		return palabras;
	}

}
