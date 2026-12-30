import { MenuPanel } from './component.js';

// export 
export * from "./component";
export * from "./types";

// Register the element with the browser

if (!window.customElements) {
  throw new Error('Custom Elements not supported');
}

if (!window.customElements.get('game-menu-panel')) {
  window.customElements.define('game-menu-panel', MenuPanel);
}
