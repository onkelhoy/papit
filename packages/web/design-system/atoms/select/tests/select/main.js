import '@papit/select';

window.events = [];
for (const name of ["input", "change"]) document.addEventListener(name, e => window.events.push(`${name}:${e.target.id}:${e.target.value}`));
document.querySelector("form").addEventListener("submit", e => {
    e.preventDefault();
    window.submitted = Array.from(new FormData(e.target));
});
