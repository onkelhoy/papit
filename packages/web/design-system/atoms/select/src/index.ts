import { Select } from './component.js';
import { Option } from 'components/option';

// export 
export * from "components/option";
export * from "./component";

// Register the elements with the browser

if (!window.customElements)
{
    throw new Error('Custom Elements not supported');
}

// options first, a select reads them
if (!window.customElements.get('pap-option'))
{
    window.customElements.define('pap-option', Option);
}

if (!window.customElements.get('pap-select'))
{
    window.customElements.define('pap-select', Select);
}
