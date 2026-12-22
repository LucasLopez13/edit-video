package com.appmalu.chat;

import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import com.appmalu.chat.ChatRepository.Conversacion;
import com.appmalu.chat.ChatRepository.Mensaje;
import com.appmalu.cola.ErrorDefinitivo;
import jakarta.annotation.PreDestroy;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Las respuestas llegan de a poco (SSE), con los eventos inicio, paso, texto y fin. Si el celular se
 * desconecta, la respuesta se termina igual y queda guardada.
 */
@RestController
@RequestMapping("/api/conversaciones")
class ChatController {

	record Pregunta(@NotBlank @Size(max = 8000) String texto) {
	}

	record Detalle(long id, String titulo, List<Mensaje> mensajes) {
	}

	private static final Logger log = LoggerFactory.getLogger(ChatController.class);

	private static final int LARGO_TITULO = 60;

	private final ChatRepository chat;

	private final Agente agente;

	private final ExecutorService hilos = Executors.newVirtualThreadPerTaskExecutor();

	ChatController(ChatRepository chat, Agente agente) {
		this.chat = chat;
		this.agente = agente;
	}

	@EventListener(ApplicationReadyEvent.class)
	void alAbrir() {
		chat.cortarPendientes();
	}

	@PreDestroy
	void alCerrar() {
		hilos.shutdownNow();
	}

	@GetMapping
	List<Conversacion> listar() {
		return chat.listar();
	}

	@GetMapping("/{id}")
	Detalle ver(@PathVariable long id) {
		return new Detalle(id, titulo(id), chat.mensajes(id));
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void borrar(@PathVariable long id) {
		chat.borrar(id);
	}

	/** Empieza una conversación con su primera pregunta. */
	@PostMapping
	SseEmitter empezar(@Valid @RequestBody Pregunta p) {
		String texto = p.texto().strip();
		String renglon = texto.replaceAll("\\s+", " ");
		long id = chat.crear(renglon.length() <= LARGO_TITULO ? renglon
				: renglon.substring(0, LARGO_TITULO).replaceAll("\\s\\S*$", "") + "…");
		return responder(id, chat.preguntar(id, texto));
	}

	@PostMapping("/{id}/mensajes")
	SseEmitter seguir(@PathVariable long id, @Valid @RequestBody Pregunta p) {
		titulo(id);
		try {
			return responder(id, chat.preguntar(id, p.texto().strip()));
		}
		catch (DuplicateKeyException e) {
			throw new ResponseStatusException(HttpStatus.CONFLICT);
		}
	}

	/** Vuelve a pedir la última respuesta, si falló. */
	@PostMapping("/{id}/reintentar")
	SseEmitter reintentar(@PathVariable long id) {
		return responder(id,
				chat.reintentar(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT)));
	}

	private String titulo(long id) {
		return chat.titulo(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
	}

	private SseEmitter responder(long conversacion, long mensaje) {
		SseEmitter emisor = new SseEmitter(Duration.ofMinutes(10).toMillis());
		Envio envio = new Envio(emisor);
		hilos.submit(() -> {
			envio.mandar("inicio", Map.of("conversacionId", conversacion));
			try {
				var r = agente.responder(conversacion, envio);
				chat.terminar(mensaje, r.texto(), r.fuentes());
			}
			catch (ErrorDefinitivo e) {
				chat.fallar(mensaje, e.getMessage());
			}
			catch (Exception e) {
				log.warn("Falló una respuesta del chat", e);
				chat.fallar(mensaje, "No se pudo responder. Revisá la conexión a internet y probá de nuevo.");
			}
			chat.mensajes(conversacion)
				.stream()
				.filter((m) -> m.id() == mensaje)
				.findFirst()
				.ifPresent((m) -> envio.mandar("fin", m));
			emisor.complete();
			try {
				agente.resumirSiHaceFalta(conversacion);
			}
			catch (Exception e) {
				// Se vuelve a intentar con el próximo mensaje.
				log.warn("No se pudo resumir la conversación {}", conversacion, e);
			}
		});
		return emisor;
	}

	/** Manda lo que va pasando mientras haya alguien del otro lado. */
	private static final class Envio implements Agente.Oyente {

		private final SseEmitter emisor;

		private boolean conectado = true;

		Envio(SseEmitter emisor) {
			this.emisor = emisor;
		}

		@Override
		public void texto(String pedazo) {
			mandar("texto", Map.of("texto", pedazo));
		}

		@Override
		public void corregir(String texto) {
			mandar("corregir", Map.of("texto", texto));
		}

		@Override
		public void paso(String descripcion) {
			mandar("paso", Map.of("texto", descripcion));
		}

		void mandar(String evento, Object datos) {
			if (!conectado) {
				return;
			}
			try {
				emisor.send(SseEmitter.event().name(evento).data(datos));
			}
			catch (IOException | IllegalStateException e) {
				conectado = false;
			}
		}

	}

}
