import { Textarea } from './component.js';

// export 
export * from "./component";
export * from "./resize";
export * from "./types";

// Register the element with the browser

if (!window.customElements) {
  throw new Error('Custom Elements not supported');
}

if (!window.customElements.get('pap-textarea')) {
  window.customElements.define('pap-textarea', Textarea);
}
