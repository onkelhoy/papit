import { DragListItem } from "components/item/component.js";
import { DragList } from "./component.js";

// export 
export * from "./component";
export * from "components/item/component";
export * from "./types";

// Register the element with the browser

if (!window.customElements)
{
    throw new Error("Custom Elements not supported");
}

if (!window.customElements.get("pap-drag-list"))
{
    window.customElements.define("pap-drag-list", DragList);
}

if (!window.customElements.get("pap-drag-list-item"))
{
    window.customElements.define("pap-drag-list-item", DragListItem);
}
