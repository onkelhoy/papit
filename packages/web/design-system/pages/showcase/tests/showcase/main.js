import { translator } from '@papit/translator';
import * as showcase from '@papit/showcase';

translator.add({ id: "en", url: "/en.json" });
translator.change("en");

// exposed for the helper tests
window.showcase = showcase;
