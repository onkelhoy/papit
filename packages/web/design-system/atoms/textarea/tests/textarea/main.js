import '@papit/textarea';

window.events = [];
for (const name of ["input", "change"]) document.addEventListener(name, e => window.events.push(`${name}:${e.target.id}`));
document.querySelector("form").addEventListener("submit", e => {
    e.preventDefault();
    window.submitted = Object.fromEntries(new FormData(e.target));
});
