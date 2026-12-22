import { useEffect, useRef } from 'react';
import { DirectionalLight, HemisphereLight, MathUtils, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { crearFreud } from './modelo';

/** Ocupa todo su contenedor, con fondo transparente. Sin WebGL no dibuja nada. */
export default function EscenaFreud({ hablando }: { hablando: boolean }) {
  const caja = useRef<HTMLDivElement>(null);
  const habla = useRef(hablando);
  habla.current = hablando;

  useEffect(() => {
    const el = caja.current!;
    let render: WebGLRenderer;
    try {
      render = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      return;
    }
    render.setPixelRatio(Math.min(devicePixelRatio, 2));
    render.domElement.className = 'absolute inset-0';
    el.append(render.domElement);

    const escena = new Scene();
    const luz = new DirectionalLight('#fff4e4', 2.6);
    luz.position.set(-2.5, 3, 4);
    const contraluz = new DirectionalLight('#a9dcff', 2.4);
    contraluz.position.set(3, 1.5, -2.5);
    escena.add(new HemisphereLight('#ffffff', '#9a83e6', 1.5), luz, contraluz);
    const freud = crearFreud();
    escena.add(freud.raiz);

    const camara = new PerspectiveCamera(26, 1, 0.1, 30);
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const meta = { x: -0.18, y: 0.02 };
    const giro = { ...meta };
    let abierta = 0;
    let anterior = performance.now();
    let parpadeo = anterior + 2200;

    const dibujar = (ahora: number) => {
      const dt = Math.min(0.05, (ahora - anterior) / 1000);
      anterior = ahora;
      const s = ahora / 1000;
      if (!quieto) {
        const silaba = 0.45 + 0.4 * Math.sin(s * 21) + 0.25 * Math.sin(s * 13.7);
        abierta = MathUtils.damp(abierta, habla.current ? Math.max(0, silaba) : 0, 16, dt);
        giro.x = MathUtils.damp(giro.x, meta.x, 5, dt);
        giro.y = MathUtils.damp(giro.y, meta.y, 5, dt);
        freud.mirar(
          giro.x + Math.sin(s * 0.7) * 0.035,
          giro.y + Math.sin(s * 1.1) * 0.015 + (habla.current ? Math.sin(s * 7) * 0.02 : 0),
        );
        freud.raiz.position.y = Math.sin(s * 1.3) * 0.012;
        const t = (ahora - parpadeo) / 170;
        freud.ojos(t > 0 && t < 1 ? Math.sin(t * Math.PI) : 0);
        if (t >= 1) parpadeo = ahora + 1800 + Math.random() * 3200;
      }
      freud.boca(abierta);
      render.render(escena, camara);
    };

    const medir = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      render.setSize(w, h);
      camara.aspect = w / h;
      // En recuadros angostos la cámara se aleja para que entren los hombros.
      camara.position.set(0, -0.3, 7.6 * Math.max(1, 0.86 / camara.aspect));
      camara.lookAt(0, -0.5, 0);
      camara.updateProjectionMatrix();
      if (quieto) dibujar(performance.now());
    };
    freud.mirar(meta.x, meta.y);
    const tamano = new ResizeObserver(medir);
    tamano.observe(el);
    medir();

    // Solo se anima mientras está en pantalla, para cuidar la batería.
    const visible = new IntersectionObserver(([e]) => {
      render.setAnimationLoop(e?.isIntersecting && !quieto ? dibujar : null);
    });
    visible.observe(el);

    const seguir = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      meta.x = MathUtils.clamp((e.clientX - r.left - r.width / 2) / innerWidth, -0.5, 0.5) * 1.1;
      meta.y = MathUtils.clamp((e.clientY - r.top - r.height * 0.35) / innerHeight, -0.5, 0.5) * 0.6;
    };
    if (!quieto) addEventListener('pointermove', seguir, { passive: true });

    return () => {
      removeEventListener('pointermove', seguir);
      visible.disconnect();
      tamano.disconnect();
      render.setAnimationLoop(null);
      freud.liberar();
      render.dispose();
      render.domElement.remove();
    };
  }, []);

  return <div ref={caja} aria-hidden className="absolute inset-0" />;
}
