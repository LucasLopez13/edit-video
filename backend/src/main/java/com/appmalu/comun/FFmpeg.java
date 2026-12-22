package com.appmalu.comun;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;
import java.util.function.IntConsumer;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Ejecuta ffmpeg y ffprobe como procesos externos. */
@Component
public class FFmpeg {

	/** Para agregar a un filtro de video, después de escalar. */
	public static final String HDR_A_SDR = ",zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,"
			+ "tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv";

	public static final String FALTA = "Falta FFmpeg en la computadora. Instalalo como dice el README y probá de nuevo.";

	private static final int MAXIMO_ERROR = 4000;

	/** El programa corrió pero terminó mal. */
	public static class Fallo extends IOException {

		Fallo(String mensaje) {
			super(mensaje);
		}

	}

	/** No está instalado o la carpeta configurada no es la correcta. */
	public static class NoInstalado extends IOException {

		NoInstalado(IOException causa) {
			super(causa);
		}

	}

	private final String carpeta;

	private final String hilos;

	FFmpeg(@Value("${appmalu.ffmpeg.carpeta}") String carpeta, @Value("${appmalu.ffmpeg.hilos}") int hilos) {
		this.carpeta = carpeta.isBlank() ? "" : carpeta.strip() + "/";
		this.hilos = Integer.toString(hilos);
	}

	/** Todo lo que se sabe del archivo, en JSON. */
	public String analizar(Path archivo) throws IOException, InterruptedException {
		StringBuilder salida = new StringBuilder();
		correr(List.of(carpeta + "ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json",
				archivo.toString()), archivo.getParent(), (linea) -> salida.append(linea).append('\n'));
		return salida.toString();
	}

	/**
	 * @param carpetaTrabajo desde donde corre: conviene usar nombres relativos, porque las rutas
	 * de Windows rompen algunos filtros
	 * @param duracion en segundos, para calcular el porcentaje
	 */
	public void convertir(List<String> argumentos, Path carpetaTrabajo, double duracion, IntConsumer progreso)
			throws IOException, InterruptedException {
		List<String> comando = new ArrayList<>(List.of(carpeta + "ffmpeg", "-y", "-nostdin", "-v", "error",
				"-nostats", "-progress", "pipe:1", "-threads", hilos, "-filter_threads", hilos));
		comando.addAll(argumentos);
		correr(comando, carpetaTrabajo, (linea) -> {
			// out_time_us=N/A hasta que sale el primer cuadro.
			if (linea.startsWith("out_time_us=") && Character.isDigit(linea.charAt(12))) {
				progreso.accept((int) (Long.parseLong(linea.substring(12)) / 10_000 / duracion));
			}
		});
	}

	/** Corre un filtro que mide algo y devuelve el final de lo que informó. */
	public String medir(List<String> argumentos, Path carpetaTrabajo) throws IOException, InterruptedException {
		List<String> comando = new ArrayList<>(List.of(carpeta + "ffmpeg", "-nostdin", "-hide_banner", "-nostats",
				"-v", "info"));
		comando.addAll(argumentos);
		return correr(comando, carpetaTrabajo, (linea) -> {
		});
	}

	/** Devuelve el final de la salida de errores, que es donde FFmpeg escribe todo. */
	private static String correr(List<String> comando, Path carpetaTrabajo, Consumer<String> salida)
			throws IOException, InterruptedException {
		Process proceso;
		try {
			proceso = new ProcessBuilder(comando).directory(carpetaTrabajo.toFile()).start();
		}
		catch (IOException e) {
			throw new NoInstalado(e);
		}
		AtomicReference<Exception> falla = new AtomicReference<>();
		// Las dos salidas se leen siempre y aparte: si se llenan, el proceso se cuelga.
		Thread lector = Thread.ofVirtual().start(() -> {
			try (var lineas = proceso.inputReader(StandardCharsets.UTF_8)) {
				lineas.lines().forEach(salida);
			}
			catch (IOException | RuntimeException e) {
				falla.set(e);
				proceso.destroyForcibly();
			}
		});
		StringBuffer errores = new StringBuffer();
		Thread lectorErrores = Thread.ofVirtual().start(() -> {
			try (InputStream in = proceso.getErrorStream()) {
				byte[] b = new byte[2048];
				int n;
				while ((n = in.read(b)) != -1) {
					errores.append(new String(b, 0, n, StandardCharsets.UTF_8));
					if (errores.length() > MAXIMO_ERROR) {
						errores.delete(0, errores.length() - MAXIMO_ERROR);
					}
				}
			}
			catch (IOException e) {
				throw new UncheckedIOException(e);
			}
		});
		try {
			int codigo = proceso.waitFor();
			lector.join();
			lectorErrores.join();
			if (falla.get() != null) {
				throw new IOException("No se pudo leer la salida de " + comando.getFirst(), falla.get());
			}
			if (codigo != 0) {
				throw new Fallo(comando.getFirst() + " terminó con " + codigo + ": " + errores);
			}
			return errores.toString();
		}
		finally {
			if (proceso.isAlive()) {
				proceso.destroyForcibly().onExit().join();
			}
		}
	}

}
