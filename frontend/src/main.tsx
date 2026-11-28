import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { WorkspaceProvider } from './store/WorkspaceProvider';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode><ErrorBoundary><WorkspaceProvider><App /></WorkspaceProvider></ErrorBoundary></StrictMode>,
);
