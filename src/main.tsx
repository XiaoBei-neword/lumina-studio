import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { FloatingHud } from './components/FloatingHud';
import { RegionOverlay } from './components/RegionOverlay';
import './index.css';

const hash = window.location.hash || '';

let RootComponent: React.FC = App;
if (hash.startsWith('#/hud')) {
  RootComponent = FloatingHud;
} else if (hash.startsWith('#/region')) {
  RootComponent = RegionOverlay;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RootComponent />
  </React.StrictMode>
);
