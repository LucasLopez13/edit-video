package com.appmalu.ia;

import java.math.BigDecimal;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class GastoRepository {

	private final JdbcClient jdbc;

	GastoRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	void anotar(String uso, String modelo, int entrada, int salida, double usd) {
		jdbc.sql("insert into gasto_ia (uso, modelo, entrada, salida, usd) values (:uso, :modelo, :e, :s, :usd)")
			.param("uso", uso)
			.param("modelo", modelo)
			.param("e", entrada)
			.param("s", salida)
			.param("usd", BigDecimal.valueOf(usd))
			.update();
	}

	/** Dólares gastados en lo que va del mes, en hora de Argentina. */
	double delMes() {
		return jdbc.sql("""
				select coalesce(sum(usd), 0) from gasto_ia
				where creado_en >= date_trunc('month', now(), 'America/Argentina/Buenos_Aires')""")
			.query(Double.class)
			.single();
	}

}
