import "@papit/button";
import "@papit/icon";
import "@papit/input";
import "@papit/popover";
import "@papit/text-editor";
import { ChatInput } from "./component.js";
import { EmojiPicker } from "./components/emoji-picker/component";
import { GifPicker } from "./components/gif-picker/component";

// export 
export * from "./component";
export * from "./components/emoji-picker/component";
export * from "./components/gif-picker/component";
export { giphy } from "./giphy";
export * from "./types";

// Register the elements with the browser

if (!window.customElements)
{
    throw new Error("Custom Elements not supported");
}

// the pickers first, the chat input uses them
if (!window.customElements.get("pap-emoji-picker")) window.customElements.define("pap-emoji-picker", EmojiPicker);
if (!window.customElements.get("pap-gif-picker")) window.customElements.define("pap-gif-picker", GifPicker);
if (!window.customElements.get("pap-chat-input")) window.customElements.define("pap-chat-input", ChatInput);
