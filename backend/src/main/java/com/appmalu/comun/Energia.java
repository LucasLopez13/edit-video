package com.appmalu.comun;

import com.sun.jna.Platform;
import com.sun.jna.platform.win32.Kernel32;

/** Evita que Windows se suspenda solo mientras hay trabajo. */
public final class Energia {

	private static final int ES_SYSTEM_REQUIRED = 1;

	private Energia() {
	}

	/** Vuelve a cero la cuenta para suspenderse. Hay que llamarlo seguido. No impide que se apague la pantalla. */
	public static boolean mantenerDespierta() {
		return Platform.isWindows() && Kernel32.INSTANCE.SetThreadExecutionState(ES_SYSTEM_REQUIRED) != 0;
	}

}
