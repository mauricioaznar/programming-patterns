import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { StoreProvider, useStore } from './store.tsx';
import { api } from './api.ts';
import { Explorer } from './prototypes/Explorer.tsx';
import { Loadout } from './prototypes/Loadout.tsx';
import { Wizard } from './prototypes/Wizard.tsx';
import { Matrix } from './prototypes/Matrix.tsx';
import { Sheets } from './prototypes/Sheets.tsx';
import './styles.css';

// Loaded on demand: three.js is much bigger than the rest of the app.
const Graph3D = lazy(() => import('./prototypes/Graph3D.tsx'));

const PAGES = [
  { path: 'explorer', title: '1 · Explorer', el: <Explorer /> },
  { path: 'loadout', title: '2 · Loadout (RPG)', el: <Loadout /> },
  { path: 'wizard', title: '3 · Wizard', el: <Wizard /> },
  { path: 'matrix', title: '4 · Matrix', el: <Matrix /> },
  { path: 'graph3d', title: '5 · 3D Graph', el: <Suspense fallback={<p>Loading 3D…</p>}><Graph3D /></Suspense> },
  { path: 'sheets', title: 'Pricesheets', el: <Sheets /> },
];

function TopBar() {
  const { selected, brokenPairs, clear, reload } = useStore();
  async function reseed() {
    if (!confirm('Wipe the database and reseed it? Saved pricesheets are lost.')) return;
    await api.reseed();
    await reload(true);
  }
  return (
    <header className="topbar">
      <span className="brand">Picklist prototypes</span>
      <nav>
        {PAGES.map((p) => <NavLink key={p.path} to={`/${p.path}`}>{p.title}</NavLink>)}
      </nav>
      <span className="spacer" />
      <span className="draft">
        <span className="muted">Draft:</span>
        {selected.length} picked
        {selected.length > 0 && (brokenPairs.length
          ? <span className="bad">· {brokenPairs.length} break(s)</span>
          : <span className="ok">· valid chain</span>)}
        <button onClick={clear} disabled={!selected.length}>Clear</button>
        <a href="/api/export"><button>Export JSON</button></a>
        <button onClick={reseed}>Reseed</button>
      </span>
    </header>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <StoreProvider>
        <TopBar />
        <main>
          <Routes>
            {PAGES.map((p) => <Route key={p.path} path={`/${p.path}`} element={p.el} />)}
            <Route path="*" element={<Navigate to="/explorer" replace />} />
          </Routes>
        </main>
      </StoreProvider>
    </BrowserRouter>
  </StrictMode>,
);
