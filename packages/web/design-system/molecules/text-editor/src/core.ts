// The editor by itself, without the toolbar and what that needs
import "@papit/textarea";
import { TextEditor } from "./component.js";

// export 
export * from "./component";
export * from "./types";
export { ariaKeys, readable } from "./keys";
export * from "./model/types";
export { parse } from "./model/parse";
export { serialize } from "./model/serialize";

// Register the element with the browser

if (!window.customElements)
{
    throw new Error("Custom Elements not supported");
}

if (!window.customElements.get("pap-text-editor"))
{
    window.customElements.define("pap-text-editor", TextEditor);
}
