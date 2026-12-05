import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initAuth } from './lib/auth';
import { initSync } from './lib/sync';
import { initPwa } from './lib/pwa';
import './styles.css';

initPwa();
initAuth().catch(console.error);
initSync();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
