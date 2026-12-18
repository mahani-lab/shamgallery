import { createRoot } from 'react-dom/client';
import { AdminPortalApp } from './admin/AdminPortalApp';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

createRoot(document.getElementById('admin-root')!).render(
  <ErrorBoundary>
    <AdminPortalApp />
  </ErrorBoundary>
);
