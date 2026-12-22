# Malu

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

Copiar `.env.example` como `.env` y completar `DB_PASSWORD` y `DEEPGRAM_API_KEY`. Si el puerto 5432 está ocupado, cambiar `DB_PORT`.

Si la app avisa que falta FFmpeg, poner su carpeta en `FFMPEG_DIR`.

El audio de cada video que se sube se envía a Deepgram para transcribirlo. El video no sale de la PC.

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

La app no tiene login: **no usar `tailscale funnel`** ni exponerla a internet.
