package com.appmalu.transcripcion;

import java.io.IOException;
import java.nio.file.Path;
import java.util.List;

public interface Transcriptor {

	String nombre();

	/** @param terminos palabras del glosario, de la más importante a la menos */
	List<Palabra> transcribir(Path audio, List<String> terminos) throws IOException, InterruptedException;

}
