import '@papit/drag-list';
import { translator } from '@papit/translator';

// tests switch language through the same store the list reads
window.translator = translator;
window.reorders = [];
document.addEventListener("reorder", e => {
    window.reorders.push({ list: e.target.id, item: e.detail.item.name, from: e.detail.from, to: e.detail.to });
});
