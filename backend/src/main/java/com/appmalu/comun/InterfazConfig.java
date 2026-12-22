package com.appmalu.comun;

import org.springframework.context.annotation.Configuration;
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

}
