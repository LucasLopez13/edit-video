import { BookOpen, Clapperboard, MessageCircle } from 'lucide-react';
import { Navigate, NavLink, Route, Routes } from 'react-router';
import { PantallaChat } from './chat/PantallaChat';
import { BotonTema } from './comun/BotonTema';
import { PanelAvisos } from './comun/PanelAvisos';
import { PantallaCursada } from './cursada/PantallaCursada';
import { PantallaIdeas } from './cursada/PantallaIdeas';
import { PantallaMateria } from './cursada/PantallaMateria';
import { PantallaMaterial } from './cursada/PantallaMaterial';
import { PantallaGlosario } from './glosario/PantallaGlosario';
import { EsperarVideos } from './videos/EsperarVideos';
import { PantallaRevision } from './videos/PantallaRevision';
import { PantallaVideos } from './videos/PantallaVideos';

const SECCIONES = [
  { ruta: '/videos', nombre: 'Videos', Icono: Clapperboard },
  { ruta: '/cursada', nombre: 'Cursada', Icono: BookOpen },
  { ruta: '/chat', nombre: 'Chat', Icono: MessageCircle },
];

export function App() {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row-reverse">
      <main className="relative mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pt-[max(1.75rem,env(safe-area-inset-top))] pb-8 md:max-w-3xl md:px-10 lg:max-w-6xl lg:px-16 lg:pt-12">
        <div className="absolute top-[max(1.4rem,calc(env(safe-area-inset-top)-0.35rem))] right-3 md:right-8 lg:top-12 lg:right-14">
          <BotonTema />
        </div>
        {/* Las rutas nuevas también van en InterfazConfig.java */}
        <Routes>
          <Route path="/videos" element={<PantallaVideos />} />
          <Route path="/videos/glosario" element={<PantallaGlosario />} />
          <Route path="/videos/:id" element={<PantallaRevision />} />
          <Route path="/cursada" element={<PantallaCursada />} />
          <Route path="/cursada/ideas" element={<PantallaIdeas />} />
          <Route path="/cursada/:id" element={<PantallaMateria />} />
          <Route path="/cursada/material/:id" element={<PantallaMaterial />} />
          <Route path="/chat/:id?" element={<PantallaChat />} />
          <Route path="*" element={<Navigate to="/videos" replace />} />
        </Routes>
      </main>
      <nav
        aria-label="Secciones"
        className="sticky bottom-0 z-10 grid grid-cols-3 border-t-2 border-borde bg-hoja pb-[env(safe-area-inset-bottom)] lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:gap-1 lg:border-t-0 lg:border-r-2 lg:px-4 lg:pt-12"
      >
        <p className="mb-8 hidden px-4 font-titulo text-4xl leading-none font-extrabold text-acento lg:block">Insight</p>
        {SECCIONES.map(({ ruta, nombre, Icono }) => (
          <NavLink
            key={ruta}
            to={ruta}
            className="flex min-h-16 flex-col items-center justify-center gap-0.5 text-tinta-suave hover:text-tinta aria-[current=page]:text-tinta lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-4 lg:text-lg lg:hover:bg-papel"
          >
            {({ isActive }) => (
              <>
                <Icono aria-hidden size={24} strokeWidth={isActive ? 2.4 : 1.9} />
                <span className={`font-titulo font-semibold ${isActive ? 'resaltado' : ''}`}>{nombre}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <PanelAvisos />
      <EsperarVideos />
    </div>
  );
}
