package com.appmalu.cursada;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

import com.appmalu.cola.ErrorDefinitivo;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.io.IOUtils;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.text.PDFTextStripper;

/** Saca el texto de un PDF, página por página. */
final class TextoPdf {

	/** Con menos letras por página, en promedio, son fotos o escaneos. */
	private static final int MINIMO_POR_PAGINA = 100;

	private TextoPdf() {
	}

	static List<String> paginas(File pdf) {
		// Lo temporal va a disco, para no llenar la memoria.
		try (PDDocument doc = Loader.loadPDF(pdf, "", null, null, IOUtils.createTempFileOnlyStreamCache())) {
			List<String> paginas = new ArrayList<>();
			PDFTextStripper lector = new PDFTextStripper();
			long letras = 0;
			for (int i = 1; i <= doc.getNumberOfPages(); i++) {
				lector.setStartPage(i);
				lector.setEndPage(i);
				String texto = Secciones.limpiar(lector.getText(doc));
				letras += texto.length();
				paginas.add(texto);
			}
			if (letras < (long) MINIMO_POR_PAGINA * paginas.size() || letras == 0) {
				throw new ErrorDefinitivo(
						"Este PDF está escaneado: son fotos de las páginas y no tiene texto para leer. Copiá el texto y usá la opción de pegarlo.");
			}
			return paginas;
		}
		catch (InvalidPasswordException e) {
			throw new ErrorDefinitivo("Este PDF tiene contraseña. Guardá una copia sin contraseña y subila.");
		}
		catch (IOException e) {
			throw new ErrorDefinitivo("No se pudo abrir el PDF. Puede estar dañado: probá descargarlo de nuevo.");
		}
	}

}
