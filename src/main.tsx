import { createRoot } from 'react-dom/client';
import '@fontsource-variable/hanken-grotesk';
import '@fontsource/big-shoulders-display/700.css';
import '@fontsource/big-shoulders-display/800.css';
import '@fontsource/big-shoulders-display/900.css';
import App from './App.tsx';
import './index.css';

try { if (localStorage.getItem('showkeeper-theme') === 'light') document.documentElement.classList.remove('dark'); } catch { /* storage blocked */ }
createRoot(document.getElementById('root')!).render(<App />);
