import { giphy } from '@papit/chat-input';

window.giphy = giphy;
window.events = [];
for (const name of ["send", "gif", "emoji", "attach", "typing"])
{
    document.addEventListener(name, e => {
        const { files, ...detail } = e.detail ?? {};
        window.events.push({ name, id: e.target.id, ...detail, ...(files ? { files: files.map(file => file.name) } : {}) });
    });
}

const pixel = color => `data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='4' height='3'><rect width='4' height='3' fill='${color}'/></svg>`;
document.querySelector("#base").gifs = {
    credit: { text: "Made here", href: "https://example.com/" },
    search: async query => {
        if (query === "fail") throw new Error("no");
        if (query === "nothing") return [];
        return ["one", "two", "three"].map(title => ({ id: title, title: `${query || "popular"} ${title}`, url: pixel("red"), still: pixel("blue"), width: 4, height: 3 }));
    },
};
