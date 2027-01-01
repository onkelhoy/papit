import { Icon } from "@papit/icon";

// Drawn from code, so a page doesn't have to host the files
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" style="fill:none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const ICONS = {
    format: svg(`<path d="M4 7V4h16v3M9 20h6M12 4v16"/>`),
    gif: svg(`<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M9.5 10a2 2 0 1 0 0 4v-1.5M13 10v4M16 14v-4h2.5M16 12h2"/>`),
    attach: svg(`<path d="m21.4 11-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>`),
    send: svg(`<path d="m22 2-7 20-4-9-9-4zM22 2 11 13"/>`),
    remove: svg(`<path d="M18 6 6 18M6 6l12 12"/>`),
    file: svg(`<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6"/>`),
    // the emoji button, and the emoji groups by their id
    emoji: svg(`<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>`),
    smileys_emotion: svg(`<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>`),
    activities: svg(`<circle cx="12" cy="12" r="10"/><path d="M12 7l4.5 3.3-1.7 5.2H9.2L7.5 10.3Z"/><path d="M12 2v5M21.5 9.5l-5 .8M17.9 20.1l-3.1-4.6M6.1 20.1l3.1-4.6M2.5 9.5l5 .8"/>`),
    animals_nature: svg(`<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.04Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>`),
    flags: svg(`<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>`),
    food_drink: svg(`<path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.46.31-.85.73-1.04A5 5 0 0 0 17 4.13 6 6 0 0 0 7 4.13a5 5 0 0 0-1.73 9.48c.42.19.73.58.73 1.04V20a1 1 0 0 0 1 1Z"/><path d="M6 17h12"/>`),
    objects: svg(`<path d="M9 18h6"/><path d="M10 22h4"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/>`),
    people_body: svg(`<path d="M18 11V6a2 2 0 0 0-4 0v1"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>`),
    recent: svg(`<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>`),
    symbols: svg(`<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>`),
    travel_places: svg(`<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>`),
};

for (const [name, icon] of Object.entries(ICONS)) Icon.icons.set(`chat-input-${name}`, icon);
