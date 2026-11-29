import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { AdminPage } from './pages/AdminPage';
import './styles.css';

const GamePage = lazy(() => import('./pages/GamePage'));
const path = window.location.pathname;

createRoot(document.getElementById('root')!).render(
  path === '/game' || path === '/overlay'
    ? <Suspense fallback={<p role="status">Đang khởi tạo renderer…</p>}><GamePage overlay={path === '/overlay'} /></Suspense>
    : <AdminPage />,
);
