import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { AdminPage } from './pages/AdminPage';
import './styles.css';

const GamePage = lazy(() => import('./pages/GamePage'));
const path = window.location.pathname;
document.documentElement.lang = path === '/game' || path === '/overlay' ? 'en' : 'vi';
document.title = 'GOAT Tower Battle';

createRoot(document.getElementById('root')!).render(
  path === '/game' || path === '/overlay'
    ? <Suspense fallback={<p role="status">CONNECTING</p>}><GamePage overlay={path === '/overlay'} /></Suspense>
    : <AdminPage />,
);
