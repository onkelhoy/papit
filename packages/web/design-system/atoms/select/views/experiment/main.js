// core
import { translator } from '@papit/translator';
import "@papit/codeblock";

// component
import '@papit/button';
import '@papit/input';
import '@papit/select';

window.onload = () => {
    console.log('[demo]: window loaded');

    translator.add({ id: "en", url: "/en.json" });
    translator.change("en");
}

// shows what the form would send
document.addEventListener("submit", e => {
    e.preventDefault();
    e.target.querySelector("output").textContent = new URLSearchParams(new FormData(e.target)).toString();
});
