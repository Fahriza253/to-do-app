import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { createAppServices } from './composition-root.ts';
import './index.css';

const services = createAppServices();
window.addEventListener('pagehide', () => {
  services.dispose();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App services={services} />
  </StrictMode>,
);
