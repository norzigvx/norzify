import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { InstallerApp } from './components/InstallerApp';
import './index.css';

const isInstaller = new URLSearchParams(window.location.search).get('mode') === 'installer';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isInstaller ? <InstallerApp /> : <App />}
  </React.StrictMode>
);
