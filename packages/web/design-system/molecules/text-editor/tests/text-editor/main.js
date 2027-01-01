import '@papit/text-editor';

window.events = [];
for (const name of ["input", "change", "send"]) document.addEventListener(name, e => window.events.push(`${name}:${e.target.id}${e.detail?.value ? `:${e.detail.value}` : ""}`));
document.querySelector("form").addEventListener("submit", e => {
    e.preventDefault();
    window.submitted = Object.fromEntries(new FormData(e.target));
});
