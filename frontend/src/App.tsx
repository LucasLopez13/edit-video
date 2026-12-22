import { BookOpen, Clapperboard, MessageCircle } from 'lucide-react';
import { Navigate, NavLink, Route, Routes } from 'react-router';
import { PantallaChat } from './chat/PantallaChat';
import { PantallaCursada } from './cursada/PantallaCursada';
import { PantallaVideos } from './videos/PantallaVideos';

const SECCIONES = [
  { ruta: '/videos', nombre: 'Videos', Icono: Clapperboard },
  { ruta: '/cursada', nombre: 'Cursada', Icono: BookOpen },
  { ruta: '/chat', nombre: 'Chat', Icono: MessageCircle },
];

export function App() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <main className="flex flex-1 flex-col px-5 pt-[max(1.75rem,env(safe-area-inset-top))] pb-8">
        {/* Las rutas nuevas también van en InterfazConfig.java */}
        <Routes>
          <Route path="/videos" element={<PantallaVideos />} />
          <Route path="/cursada" element={<PantallaCursada />} />
          <Route path="/chat" element={<PantallaChat />} />
          <Route path="*" element={<Navigate to="/videos" replace />} />
        </Routes>
      </main>
      <nav
        aria-label="Secciones"
        className="sticky bottom-0 grid grid-cols-3 border-t-2 border-tinta bg-hoja pb-[env(safe-area-inset-bottom)]"
      >
        {SECCIONES.map(({ ruta, nombre, Icono }) => (
          <NavLink
            key={ruta}
            to={ruta}
            className="flex min-h-16 flex-col items-center justify-center gap-0.5 text-tinta-suave aria-[current=page]:text-tinta"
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
    </div>
  );
}
