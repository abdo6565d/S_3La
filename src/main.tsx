import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { installStaticApiBridge } from './lib/staticApiBridge';

// The site is fully static (GitHub Pages, no server). This bridge answers
// the old /api/* calls in the browser: AI via the user's own Gemini key,
// project sharing via self-contained encoded links.
installStaticApiBridge();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
