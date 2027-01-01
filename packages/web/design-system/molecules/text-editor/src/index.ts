import "@papit/button";
import "@papit/group";
import "@papit/icon";
import "@papit/input";
import "@papit/popover";
import { TextEditorToolbar } from "./components/toolbar/component";

// export 
export * from "./core";
export * from "./components/toolbar/component";

// Register the element with the browser

if (!window.customElements)
{
    throw new Error("Custom Elements not supported");
}

if (!window.customElements.get("pap-text-editor-toolbar"))
{
    window.customElements.define("pap-text-editor-toolbar", TextEditorToolbar);
}
