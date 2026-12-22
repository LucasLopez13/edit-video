package com.appmalu.videos;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import com.appmalu.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class VideoApiTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcClient jdbc;

	@Test
	void sinVideosDevuelveListaVacia() throws Exception {
		mvc.perform(get("/api/videos")).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
	}

	@Test
	void listaDelMasNuevoAlMasViejo() throws Exception {
		jdbc.sql("""
				insert into video (titulo, estado, creado_en) values
				('Viejo', 'TERMINADO', now() - interval '1 day'), ('Nuevo', 'SUBIDO', now())""").update();
		mvc.perform(get("/api/videos"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[*].titulo", contains("Nuevo", "Viejo")))
			.andExpect(jsonPath("$[0].estado").value("SUBIDO"));
	}

	@ParameterizedTest
	@EnumSource(EstadoVideo.class)
	void laBaseAceptaTodosLosEstados(EstadoVideo estado) {
		jdbc.sql("insert into video (titulo, estado) values ('x', :e)").param("e", estado.name()).update();
	}

	@ParameterizedTest
	@ValueSource(strings = { "/videos", "/videos/123", "/cursada", "/chat" })
	void recargarUnaPantallaDevuelveLaInterfaz(String ruta) throws Exception {
		mvc.perform(get(ruta)).andExpect(status().isOk()).andExpect(forwardedUrl("/index.html"));
	}

	@Test
	void elManifiestoSeEntregaConSuTipo() throws Exception {
		// Solo existe si la interfaz está compilada (scripts/compilar.ps1).
		assumeTrue(getClass().getResource("/static/manifest.json") != null);
		mvc.perform(get("/manifest.json"))
			.andExpect(status().isOk())
			.andExpect(content().contentType("application/json"));
	}

	@Test
	void laPaginaNoSeGuardaEnCachePeroSusArchivosSi() throws Exception {
		assumeTrue(getClass().getResource("/static/index.html") != null);
		String pagina = mvc.perform(get("/index.html"))
			.andExpect(header().string("Cache-Control", "no-store"))
			.andReturn().getResponse().getContentAsString();
		var archivo = java.util.regex.Pattern.compile("/assets/[^\"]+\\.js").matcher(pagina);
		assertTrue(archivo.find());
		mvc.perform(get(archivo.group()))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "max-age=31536000, public, immutable"));
	}

	@Test
	void cambiaElNombre() throws Exception {
		var id = jdbc
			.sql("insert into video (titulo, estado, archivo, tamano) values ('IMG_1', 'SUBIDO', 'x', 1) returning id")
			.query(UUID.class)
			.single();
		renombrar(id, " Apego  seguro ").andExpect(status().isOk()).andExpect(jsonPath("$.titulo").value("Apego seguro"));
		renombrar(id, "  ").andExpect(status().isBadRequest());
		renombrar(UUID.randomUUID(), "x").andExpect(status().isNotFound());
	}

	private ResultActions renombrar(UUID id, String titulo) throws Exception {
		return mvc.perform(patch("/api/videos/{id}", id).contentType("application/json")
			.content("{\"titulo\":\"" + titulo + "\"}"));
	}

	@Test
	void entregaLasImagenesDeLosStickers() throws Exception {
		mvc.perform(get("/api/stickers/cerebro.png"))
			.andExpect(status().isOk())
			.andExpect(content().contentType("image/png"));
		mvc.perform(get("/api/stickers/nada.png")).andExpect(status().isNotFound());
	}

	@Test
	void unaRutaDeApiInexistenteDa404() throws Exception {
		mvc.perform(get("/api/no-existe")).andExpect(status().isNotFound());
	}

}
