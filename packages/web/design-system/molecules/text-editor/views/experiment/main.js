// core
import { translator } from '@papit/translator';
import "@papit/codeblock";
import "@papit/markdown";

// component
import '@papit/text-editor';

window.onload = () => {
    translator.add({ id: "en", url: "/en.json" });
    translator.change("en");
}
