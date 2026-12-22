// Prueba técnica de la fase 0 (descartable). Uso en README.md de esta carpeta.
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { PRESETS, FPS, calcularTramos, generarAss, generarFiltro } from './logica.mjs';

const RAIZ = path.resolve(import.meta.dirname, '..');
const SALIDA = path.join(RAIZ, 'data', 'spike');

function correr(cmd, args, cwd) {
  return new Promise((ok, mal) => {
    const p = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => mal(e.code === 'ENOENT' ? new Error(`No encuentro ${cmd}. Instalá FFmpeg y abrí otra terminal.`) : e));
    p.on('close', (c) => (c === 0 ? ok({ out, err }) : mal(new Error(`${cmd} terminó con ${c}:\n${err.slice(-3000)}`))));
  });
}

async function analizar(video) {
  const { out } = await correr('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', video]);
  const j = JSON.parse(out);
  const v = j.streams.find((s) => s.codec_type === 'video');
  if (!v) throw new Error('El archivo no tiene video.');
  if (!j.streams.some((s) => s.codec_type === 'audio')) throw new Error('El video no tiene audio.');
  return {
    duracion: Number(j.format.duration),
    mb: Math.round(j.format.size / 1e6),
    codec: v.codec_name,
    tamano: `${v.width}x${v.height}`,
    fps: v.avg_frame_rate,
    rotacion: v.side_data_list?.find((s) => 'rotation' in s)?.rotation ?? 0,
    transferencia: v.color_transfer ?? 'sin dato',
    hdr: ['arib-std-b67', 'smpte2084'].includes(v.color_transfer),
  };
}

async function transcribir(video, glosario, base) {
  const clave = process.env.DEEPGRAM_API_KEY;
  if (!clave) throw new Error('Falta DEEPGRAM_API_KEY (ponela en .env).');
  const audio = path.join(SALIDA, `${base}.flac`);
  await correr('ffmpeg', ['-y', '-v', 'error', '-i', video, '-map', '0:a:0', '-af', 'aresample=16000:async=1:first_pts=0', '-ac', '1', audio]);
  const cuerpo = await readFile(audio);
  const terminos = glosario
    ? (await readFile(glosario, 'utf8')).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 100)
    : [];
  for (const [nombre, lista] of [['sin-glosario', []], ...(terminos.length ? [['con-glosario', terminos]] : [])]) {
    const q = new URLSearchParams({ model: 'nova-3', language: 'es-419', punctuate: 'true' });
    lista.forEach((t) => q.append('keyterm', t));
    const r = await fetch(`https://api.deepgram.com/v1/listen?${q}`, {
      method: 'POST',
      headers: { Authorization: `Token ${clave}`, 'Content-Type': 'audio/flac' },
      body: cuerpo,
    });
    if (!r.ok) throw new Error(`Deepgram respondió ${r.status}: ${(await r.text()).slice(0, 500)}`);
    const alt = (await r.json()).results.channels[0].alternatives[0];
    const palabras = alt.words.map((w) => ({
      texto: w.punctuated_word ?? w.word, inicio: w.start, fin: w.end, confianza: w.confidence,
    }));
    const destino = path.join(SALIDA, `${base}.${nombre}.json`);
    await writeFile(destino, JSON.stringify(palabras, null, 1));
    console.log(`\n== ${nombre} (${palabras.length} palabras) -> ${destino}\n${alt.transcript}`);
  }
}

async function render(video, archivoPalabras, base, o) {
  const preset = PRESETS[o.ritmo];
  if (!preset) throw new Error(`Ritmo desconocido. Opciones: ${Object.keys(PRESETS).join(', ')}`);
  const info = await analizar(video);
  console.log(info);
  const palabras = JSON.parse((await readFile(archivoPalabras, 'utf8')).replace(/^\uFEFF/, ''));
  const tramos = calcularTramos(palabras, info.duracion, preset);
  if (!tramos.length) throw new Error('No hay palabras: no queda nada para conservar.');
  const nombre = `${base}.${o.ritmo}.${o.encoder}`;
  await writeFile(path.join(SALIDA, `${nombre}.ass`), generarAss(palabras, tramos));
  await writeFile(path.join(SALIDA, `${nombre}.filtro.txt`), generarFiltro(tramos, { hdr: info.hdr, ass: `${nombre}.ass` }));
  await writeFile(path.join(SALIDA, `${nombre}.tramos.json`), JSON.stringify(tramos));
  const codec = o.encoder === 'qsv'
    ? ['-c:v', 'h264_qsv', '-global_quality', '21', '-preset', 'medium']
    : ['-c:v', 'libx264', '-preset', o.velocidad, '-crf', '20', '-threads', o.hilos];
  const t0 = performance.now();
  // Se ejecuta en la carpeta de salida: las rutas C:\ rompen el filtro ass.
  const { err } = await correr('ffmpeg', [
    '-y', '-hide_banner', '-nostats', '-benchmark', '-i', path.resolve(video),
    '-/filter_complex', `${nombre}.filtro.txt`, '-map', '[v]', '-map', '[a]',
    ...codec, '-pix_fmt', o.encoder === 'qsv' ? 'nv12' : 'yuv420p',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', `${nombre}.mp4`,
  ], SALIDA);
  const seg = (performance.now() - t0) / 1000;
  const esperado = tramos.reduce((s, t) => s + t.fin - t.ini, 0) / FPS;
  const ram = Number(err.match(/maxrss=(\d+)/)?.[1] ?? 0) / 1024;
  console.log({
    archivo: path.join(SALIDA, `${nombre}.mp4`),
    tramos: tramos.length,
    originalSeg: info.duracion.toFixed(1),
    finalSeg: esperado.toFixed(1),
    renderSeg: seg.toFixed(1),
    minutosDeRenderPorMinutoOriginal: (seg / info.duracion).toFixed(2),
    ramMaxMB: Math.round(ram),
  });
}

const { values: o, positionals: [cmd, video, palabras] } = parseArgs({
  allowPositionals: true,
  options: {
    glosario: { type: 'string' },
    ritmo: { type: 'string', default: 'normal' },
    encoder: { type: 'string', default: 'x264' },
    velocidad: { type: 'string', default: 'veryfast' },
    hilos: { type: 'string', default: '0' },
  },
});

try {
  try { process.loadEnvFile(path.join(RAIZ, '.env')); } catch { /* .env es opcional */ }
  await mkdir(SALIDA, { recursive: true });
  const base = video && path.parse(video).name.replace(/[^\w-]/g, '_');
  if (cmd === 'info' && video) console.log(await analizar(video));
  else if (cmd === 'transcribir' && video) await transcribir(video, o.glosario, base);
  else if (cmd === 'render' && video && palabras) await render(video, palabras, base, o);
  else throw new Error('Uso: node spike/spike.mjs info|transcribir|render <video> [palabras.json] (ver spike/README.md)');
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
