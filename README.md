# Insight

App web personal para editar videos cortos, organizar la cursada y pedir ideas a un agente de IA.

- `backend/`: Java 21, Spring Boot y PostgreSQL
- `frontend/`: React, TypeScript y Tailwind
- `spike/`: prueba técnica de video (descartable)

Todos los comandos se corren desde la raíz, en PowerShell.

## Requisitos

- JDK 21, con `JAVA_HOME` apuntando a él
- Node 24.15 o superior
- FFmpeg "full": `winget install --id Gyan.FFmpeg -e --source winget`
- PostgreSQL 17: con Docker en desarrollo, instalado en Windows en la PC de casa

## Configuración

Copiar `.env.example` como `.env` y completar `DB_PASSWORD`, `DEEPGRAM_API_KEY` y `GEMINI_API_KEY`. Si el puerto 5432 está ocupado, cambiar `DB_PORT`.

Si la app avisa que falta FFmpeg, poner su carpeta en `FFMPEG_DIR`.

El audio de cada video que se sube se envía a Deepgram para transcribirlo. El video no sale de la PC.

El texto de los programas y apuntes, lo que se escribe en el chat y las transcripciones que consulta se envían a la IA. No cargar datos personales, casos clínicos ni datos de pacientes.

- **Gemini gratis** (por defecto): la clave se crea en https://aistudio.google.com/api-keys, en un proyecto **sin facturación**. Google puede usar lo que se envía para mejorar sus productos, y puede leerlo una persona. Tiene un límite de uso por minuto y por día.
- **Gemini pago:** con la clave de un proyecto con facturación, poner `GEMINI_PAGO=true`. Así la app cuenta el gasto y Google no usa los datos para mejorar sus productos.
- **Claude** (pago): `IA_PROVEEDOR=claude` y `ANTHROPIC_API_KEY`.

La IA paga se frena al llegar a `IA_TOPE_MENSUAL` (USD 8 por mes). Los cambios del `.env` se toman al reiniciar la app.

## PC de desarrollo

```powershell
docker compose up -d
powershell -ExecutionPolicy Bypass -File scripts/compilar.ps1 -ConTests
powershell -ExecutionPolicy Bypass -File scripts/iniciar.ps1
```

La app queda en http://localhost:8095.

Para ver los cambios de la interfaz al instante, con la app iniciada:

```powershell
cd frontend; npm run dev
```

Y abrir http://localhost:5180.

Para revisar cómo responde el chat, con la app iniciada y la clave de la IA cargada (usa parte del límite gratis del día):

```powershell
node scripts/control.mjs
```

Deja las respuestas en `data/control.md`.

## PC de casa

1. Instalar los requisitos. Con PostgreSQL ya instalado, crear la base con `psql -U postgres`:

   ```sql
   create user appmalu with password 'LA_MISMA_DEL_ENV';
   create database appmalu owner appmalu;
   ```

   En `postgresql.conf`: `shared_buffers = 256MB` y `max_connections = 20`. Reiniciar el servicio.

2. Compilar (sin `-ConTests`, que necesita Docker) e iniciar:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/compilar.ps1
   powershell -ExecutionPolicy Bypass -File scripts/iniciar.ps1
   ```

3. Instalar Tailscale en la PC y en el celular, con la misma cuenta. Activar MagicDNS y los certificados HTTPS en la consola de Tailscale.

4. Publicar la app en la red privada (confirmar la opción con `tailscale serve --help`):

   ```powershell
   tailscale serve --bg 8095
   ```

5. En el celular, abrir la dirección `https://….ts.net` que muestra el comando y elegir "Agregar a pantalla de inicio".

6. Activar la copia diaria de la base: en el `.env`, poner en `COPIAS_DIR` una carpeta que se sincronice sola (OneDrive o Google Drive) y en `PG_DUMP` la ruta de `pg_dump.exe`. Se guardan las últimas 14. Tienen el texto de los apuntes y las charlas, así que esa cuenta tiene que ser de ella. **Los videos no se copian.**

7. Hacer que se inicie sola al entrar a Windows, desde una PowerShell como administrador y con el usuario de siempre:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/arranque.ps1
   ```

   Para deshacerlo, el mismo comando con `-Quitar`. El registro queda en `data/insight.log`.

8. Que la PC no se suspenda enchufada. La app evita que se suspenda mientras procesa, pero suspendida no atiende al celular:

   ```powershell
   powercfg /change standby-timeout-ac 0
   ```

La app no tiene login: **no usar `tailscale funnel`** ni exponerla a internet.

### Actualizar

```powershell
Stop-ScheduledTask -TaskName Insight
git pull
powershell -ExecutionPolicy Bypass -File scripts/compilar.ps1
Start-ScheduledTask -TaskName Insight
```

Si la compilación dice que el archivo está en uso, la app sigue abierta: cerrar `java.exe` desde el Administrador de tareas.

### Recuperar una copia

Reemplaza todo lo que hay en la base. Con la app detenida:

```powershell
& "C:\Program Files\PostgreSQL\17\bin\pg_restore.exe" --clean --if-exists --no-owner -h localhost -U appmalu -d appmalu "RUTA\insight-AAAA-MM-DD.dump"
```

### Espacio en disco

A los 7 días de terminado un video se borra la grabación original y queda solo el video final. La app avisa si quedan menos de 10 GB.
