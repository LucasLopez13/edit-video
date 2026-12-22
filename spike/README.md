# Prueba técnica

Código descartable para validar transcripción, cortes, subtítulos y render antes de construir la app.

**Necesita:** Node 22 o superior y FFmpeg "full" (`winget install --id Gyan.FFmpeg -e --source winget`; después, abrir otra terminal).

Todo se corre desde la raíz del repo. Los resultados quedan en `data/spike/`, que no se sube a git.

## Sin video real ni claves

```powershell
node --test "spike/*.test.mjs"
powershell -ExecutionPolicy Bypass -File spike/generar-prueba.ps1
node spike/spike.mjs render data/spike/prueba.mov data/spike/prueba.palabras.json
```

El reloj en pantalla muestra el tiempo original: salta en cada corte.

## Con un video real

1. Crear `.env` en la raíz con `DEEPGRAM_API_KEY=...`
2. Correr:

```powershell
node spike/spike.mjs info VIDEO.mov
node spike/spike.mjs transcribir VIDEO.mov --glosario spike/glosario.txt
node spike/spike.mjs render VIDEO.mov data/spike/VIDEO.con-glosario.json
```

`transcribir` envía el audio a Deepgram dos veces, sin y con glosario, para comparar.

## Opciones de `render`

| Opción | Valores | Por defecto |
|---|---|---|
| `--ritmo` | `suave`, `normal`, `agil` | `normal` |
| `--encoder` | `x264`, `qsv` (GPU Intel) | `x264` |
| `--velocidad` | presets de x264 | `veryfast` |
| `--hilos` | número, `0` es automático | `0` |

Al terminar muestra el tiempo y la RAM máxima de FFmpeg.
