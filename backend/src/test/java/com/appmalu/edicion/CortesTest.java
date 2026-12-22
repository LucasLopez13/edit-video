package com.appmalu.edicion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.util.ArrayList;
import java.util.List;

import com.appmalu.edicion.Cortes.Tramo;
import com.appmalu.transcripcion.Palabra;
import org.junit.jupiter.api.Test;

class CortesTest {

	/** Palabras de 0,3 s: "texto@inicio". */
	static List<Palabra> palabras(String... descripciones) {
		List<Palabra> lista = new ArrayList<>();
		for (String d : descripciones) {
			int arroba = d.lastIndexOf('@');
			double inicio = Double.parseDouble(d.substring(arroba + 1));
			lista.add(new Palabra(lista.size(), d.substring(0, arroba), inicio, inicio + 0.3, 1));
		}
		return lista;
	}

	static List<Palabra> seguidas(String frase) {
		String[] textos = frase.split(" ");
		for (int i = 0; i < textos.length; i++) {
			textos[i] += "@" + (1 + i * 0.35);
		}
		return palabras(textos);
	}

	static List<String> textos(List<Palabra> palabras) {
		return Grupo.armar(palabras, Cortes.calcular(palabras, 100, Ritmo.NORMAL))
			.stream()
			.map((g) -> String.join(" ", g.partes().stream().map(Grupo.Parte::texto).toList()))
			.toList();
	}

	@Test
	void sacaSoloLasPausasLargasYDejaAire() {
		var p = palabras("hola@1", "che@1.6", "bueno@4");
		assertThat(Cortes.calcular(p, 10, Ritmo.NORMAL).tramos()).containsExactly(new Tramo(27, 63), new Tramo(117, 135));
		assertThat(Cortes.calcular(p, 10, Ritmo.AGIL).tramos()).hasSize(2);
		assertThat(Cortes.calcular(palabras("a@1", "b@1.8"), 10, Ritmo.NORMAL).tramos()).hasSize(1);
		assertThat(Cortes.calcular(palabras("a@1", "b@1.8"), 10, Ritmo.AGIL).tramos()).hasSize(2);
	}

	@Test
	void noSeSaleDelVideo() {
		assertThat(Cortes.calcular(palabras("a@0", "b@9.8"), 10, Ritmo.SUAVE).tramos()).first().isEqualTo(new Tramo(0, 17));
		assertThat(Cortes.calcular(palabras("a@0", "b@9.8"), 10, Ritmo.SUAVE).tramos()).last()
			.extracting(Tramo::fin).isEqualTo(300);
		assertThat(Cortes.calcular(List.of(), 10, Ritmo.NORMAL).duracion()).isZero();
	}

	@Test
	void remapeaDescontandoLoCortado() {
		var c = new Cortes(List.of(new Tramo(30, 60), new Tramo(120, 150)));
		assertThat(c.remapear(0)).isZero();
		assertThat(c.remapear(1.5)).isCloseTo(0.5, within(1e-9));
		assertThat(c.remapear(3)).as("en el corte").isCloseTo(1, within(1e-9));
		assertThat(c.remapear(4.5)).isCloseTo(1.5, within(1e-9));
		assertThat(c.remapear(9)).isCloseTo(2, within(1e-9));
		assertThat(c.duracion()).isEqualTo(2);
	}

	@Test
	void noDejaPalabrasSueltasSiSePuedeEvitar() {
		assertThat(textos(seguidas("Y, si no, también tenemos el otro consultorio")))
			.allSatisfy((t) -> assertThat(t).contains(" "));
		assertThat(textos(seguidas("uno dos tres cuatro cinco"))).allSatisfy((t) -> assertThat(t).contains(" "));
		assertThat(textos(seguidas("Bien. Hoy hablamos de apego"))).first().isEqualTo("Bien.");
	}

	@Test
	void losGruposEntranEnUnaLinea() {
		var grupos = textos(seguidas("la contratransferencia es una respuesta emocional del analista frente al paciente"));
		assertThat(grupos).allSatisfy((t) -> assertThat(t.length()).isLessThanOrEqualTo(Grupo.MAXIMO_LETRAS));
		assertThat(String.join(" ", grupos)).endsWith("frente al paciente");
		var larga = palabras("desinstitucionalización@1");
		assertThat(Grupo.armar(larga, Cortes.calcular(larga, 10, Ritmo.NORMAL)).getFirst().escala()).isLessThan(1);
	}

	@Test
	void unaPalabraVaciaNoSeEscribeYElTextoNoParpadea() {
		var p = palabras("queda@1", "2380@1.4", "@1.8", "acá@2.2", "Fin@2.7");
		var grupos = Grupo.armar(p, Cortes.calcular(p, 10, Ritmo.NORMAL));
		assertThat(grupos).flatExtracting(Grupo::partes).extracting(Grupo.Parte::texto)
			.containsExactly("queda", "2380", "acá", "Fin");
		for (int i = 1; i < grupos.size(); i++) {
			assertThat(grupos.get(i - 1).fin()).isEqualTo(grupos.get(i).ini());
		}
	}

	@Test
	void losSubtitulosSiguenLosCortesYNoAceptanOrdenes() {
		var p = palabras("Hola@1", "{\\b1}Freud@4");
		var c = Cortes.calcular(p, 10, Ritmo.NORMAL);
		String ass = Ass.generar(Grupo.armar(p, c), c, Estilo.COLOR, "#ffe500");
		// Primer tramo: cuadros 27 a 45. La segunda palabra empieza 3 cuadros después de ese final.
		assertThat(ass).contains("Dialogue: 0,0:00:00.10,0:00:00.70,Base")
			.contains("Dialogue: 0,0:00:00.70,")
			.contains("{\\c&H00e5ff&}b1Freud{\\c&HFFFFFF&}");
		assertThat(Ass.generar(Grupo.armar(p, c), c, Estilo.MARCADOR, "#ffe500")).contains("{\\rActiva}Hola{\\rBase}");
	}

	/** FFmpeg rechaza unas 100 sumas seguidas: un video largo con muchos cortes no se podía armar. */
	@Test
	void conMuchosCortesLaSumaVaAgrupada() {
		var tramos = java.util.stream.IntStream.range(0, 400).mapToObj((i) -> new Tramo(i * 45, i * 45 + 18)).toList();
		String filtro = Filtro.video(new Cortes(tramos), false, List.of(), "null");
		String suma = filtro.substring(filtro.indexOf('\'') + 1, filtro.lastIndexOf('\''));
		assertThat(suma.split("between", -1)).hasSize(401);
		int[] sumasPorNivel = new int[50];
		int nivel = 0;
		for (char c : suma.toCharArray()) {
			switch (c) {
				case '(' -> sumasPorNivel[++nivel] = 0;
				case ')' -> nivel--;
				case '+' -> assertThat(++sumasPorNivel[nivel]).isLessThanOrEqualTo(1);
				default -> {
				}
			}
		}
	}

}
