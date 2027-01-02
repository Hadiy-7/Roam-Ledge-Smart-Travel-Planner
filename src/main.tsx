import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Handle official Google Maps JS API auth/billing callback without monkey-patching console.error
// or confusing unrelated localStorage QuotaExceededError messages with Maps failures.
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

createRoot(document.getElementById('root')!).render(<App />);
