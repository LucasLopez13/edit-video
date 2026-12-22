package com.appmalu.comun;

import java.time.Duration;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Las pantallas las resuelve React: al abrir o recargar una de estas rutas hay que
 * devolver index.html. Las rutas nuevas del frontend se agregan acá.
 */
@Configuration
class InterfazConfig implements WebMvcConfigurer {

	private static final String[] PANTALLAS = { "/videos/**", "/cursada/**", "/chat/**" };

	@Override
	public void addViewControllers(ViewControllerRegistry registro) {
		for (String ruta : PANTALLAS) {
			registro.addViewController(ruta).setViewName("forward:/index.html");
		}
	}

	/** Vite les cambia el nombre cuando cambia el contenido: se pueden guardar para siempre. */
	@Override
	public void addResourceHandlers(ResourceHandlerRegistry registro) {
		registro.addResourceHandler("/assets/**")
			.addResourceLocations("classpath:/static/assets/")
			.setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable());
		registro.addResourceHandler("/api/stickers/*.png")
			.addResourceLocations("classpath:/stickers/")
			.setCacheControl(CacheControl.maxAge(Duration.ofDays(1)));
	}

}
