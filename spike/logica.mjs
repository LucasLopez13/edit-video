// Lógica pura de la prueba: cortes, remapeo, agrupado y .ass. Sin E/S.
export const FPS = 30;

export const PRESETS = {
  suave: { pausa: 0.9, antes: 0.15, despues: 0.25 },
  normal: { pausa: 0.6, antes: 0.1, despues: 0.18 },
  agil: { pausa: 0.35, antes: 0.06, despues: 0.12 },
};

/** Tramos a conservar, en cuadros: [{ ini, fin }) sobre el tiempo original. */
export function calcularTramos(palabras, duracion, { pausa, antes, despues }) {
  const total = Math.floor(duracion * FPS);
  const tramos = [];
  let finAnterior = -Infinity;
  for (const p of palabras) {
    const ini = Math.max(0, Math.floor((p.inicio - antes) * FPS));
    const fin = Math.min(total, Math.ceil((p.fin + despues) * FPS));
    const ultimo = tramos.at(-1);
    if (ultimo && (p.inicio - finAnterior < pausa || ini <= ultimo.fin)) {
      ultimo.fin = Math.max(ultimo.fin, fin);
    } else if (fin > ini) {
      tramos.push({ ini, fin });
    }
    finAnterior = Math.max(finAnterior, p.fin);
  }
  return tramos;
}

/** Tiempo original (s) -> tiempo del video final (s). Lo que cae en un corte va al borde. */
export function remapear(t, tramos) {
  const f = t * FPS;
  let acumulado = 0;
  for (const { ini, fin } of tramos) {
    if (f < ini) break;
    if (f <= fin) return (acumulado + f - ini) / FPS;
    acumulado += fin - ini;
  }
  return acumulado / FPS;
}

/** Grupos de hasta 4 palabras que no cruzan puntuación, pausas ni cortes. */
export function agrupar(palabras, tramos) {
  const tramoDe = (p) => tramos.findIndex((s) => p.inicio * FPS >= s.ini && p.inicio * FPS <= s.fin);
  const grupos = [];
  let actual = [];
  palabras.forEach((p, i) => {
    actual.push(p);
    const sig = palabras[i + 1];
    const largo = actual.map((x) => x.texto).join(' ').length;
    if (
      !sig ||
      actual.length === 4 ||
      /[.,;:!?…]$/.test(p.texto) ||
      sig.inicio - p.fin > 0.4 ||
      largo + 1 + sig.texto.length > 22 ||
      tramoDe(sig) !== tramoDe(p)
    ) {
      grupos.push(actual);
      actual = [];
    }
  });
  return grupos;
}

const tiempoAss = (s) => {
  const cs = Math.max(0, Math.round(s * 100));
  const dos = (n) => String(n).padStart(2, '0');
  return `${Math.floor(cs / 360000)}:${dos(Math.floor(cs / 6000) % 60)}:${dos(Math.floor(cs / 100) % 60)}.${dos(cs % 100)}`;
};
const limpiar = (t) => t.replace(/[{}\\]/g, '').replace(/\s+/g, ' ');

export function generarAss(palabras, tramos) {
  const eventos = [];
  const grupos = agrupar(palabras, tramos);
  grupos.forEach((grupo, g) => {
    const siguiente = grupos[g + 1]?.[0];
    grupo.forEach((p, i) => {
      const ini = remapear(p.inicio, tramos);
      let fin = remapear(p.fin, tramos) + 0.15;
      if (grupo[i + 1]) fin = remapear(grupo[i + 1].inicio, tramos);
      else if (siguiente) fin = Math.min(fin, remapear(siguiente.inicio, tramos));
      if (fin <= ini) return;
      const texto = grupo
        .map((x, j) => (j === i ? `{\\c&H00E5FF&}${limpiar(x.texto)}{\\c&HFFFFFF&}` : limpiar(x.texto)))
        .join(' ');
      eventos.push(`Dialogue: 0,${tiempoAss(ini)},${tiempoAss(fin)},Base,,0,0,0,,{\\an5\\pos(540,1300)}${texto}`);
    });
  });
  return `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Base,Arial Black,72,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,6,2,5,120,120,420,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${eventos.join('\n')}
`;
}

/** Grafo de filtros: una sola pasada desde el original. */
export function generarFiltro(tramos, { hdr, ass }) {
  const sel = tramos.map((s) => `between(n,${s.ini},${s.fin - 1})`).join('+');
  const video = [
    `fps=${FPS}:start_time=0`,
    `select='${sel}'`,
    `setpts=N/${FPS}/TB`,
    'scale=1080:1920:force_original_aspect_ratio=increase:flags=bicubic',
    'crop=1080:1920',
    ...(hdr
      ? ['zscale=t=linear:npl=203', 'format=gbrpf32le', 'zscale=p=bt709', 'tonemap=hable:desat=0', 'zscale=t=bt709:m=bt709:r=tv']
      : []),
    'format=yuv420p',
    `ass=${ass}`,
  ].join(',');
  const n = tramos.length;
  const ramas = tramos.map((s, i) => {
    const dur = (s.fin - s.ini) / FPS;
    return `[x${i}]atrim=start=${(s.ini / FPS).toFixed(6)}:end=${(s.fin / FPS).toFixed(6)},asetpts=PTS-STARTPTS,` +
      `afade=t=in:d=0.012,afade=t=out:st=${Math.max(0, dur - 0.012).toFixed(6)}:d=0.012[y${i}]`;
  });
  return [
    `[0:v:0]${video}[v]`,
    `[0:a:0]aresample=48000:async=1:first_pts=0,apad=pad_dur=1,asplit=${n}${tramos.map((_, i) => `[x${i}]`).join('')}`,
    ...ramas,
    `${tramos.map((_, i) => `[y${i}]`).join('')}concat=n=${n}:v=0:a=1,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]`,
  ].join(';\n');
}
