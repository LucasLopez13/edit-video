package com.appmalu.ia;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

/**
 * La IA, sin importar de qué empresa. Cada una controla el gasto antes de cada pedido. Si algo no tiene
 * arreglo reintentando lanza ErrorDefinitivo, con un mensaje para ella.
 */
public interface Ia {

	/** @param esquema JSON Schema de los datos que recibe */
	record Herramienta(String nombre, String descripcion, Map<String, Object> esquema) {
	}

	/** Un mensaje ya escrito de la conversación. */
	record Turno(boolean deElla, String texto) {
	}

	/** La IA pide usar una herramienta. */
	record Uso(String id, String nombre, Map<String, Object> datos) {
	}

	record Resultado(Uso uso, String texto, boolean error) {
	}

	enum Fin {

		LISTO,
		/** Pide herramientas: hay que mandarle los resultados y seguir. */
		USAR,
		/** Se quedó sin espacio. */
		LARGO,
		/** No quiso responder. */
		NEGADA

	}

	record Vuelta(Fin fin, List<Uso> usos) {
	}

	/** Una respuesta en curso, que puede llevar varias vueltas. Se usa desde un solo hilo. */
	interface Charla {

		/**
		 * @param alEscribir recibe el texto a medida que llega
		 * @param alEmpezarDeNuevo se cortó: lo que escribió en esta vuelta no vale y viene otra vez
		 */
		Vuelta seguir(Consumer<String> alEscribir, Runnable alEmpezarDeNuevo) throws IOException;

		/** Lo que pidió en la última vuelta, en el mismo orden. */
		void agregar(List<Resultado> resultados);

	}

	/** La empresa que recibe los datos. */
	String empresa();

	/** Si esa empresa puede usar lo que se manda para mejorar sus productos. */
	boolean compartida();

	/**
	 * Un pedido suelto que devuelve JSON con la forma pedida.
	 * @param uso para qué es, para el registro de gastos
	 */
	String pedirJson(String uso, String sistema, String pedido, String esquema) throws IOException;

	/** @param contexto se suma a las instrucciones; va aparte porque cambia entre conversaciones */
	Charla conversar(String uso, String sistema, String contexto, List<Herramienta> herramientas, List<Turno> historia);

}
