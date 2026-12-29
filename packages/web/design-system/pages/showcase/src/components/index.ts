import { ShowcaseAssets } from "./assets";
import { ShowcaseInteractive } from "./interactive";
import { ShowcaseOverview } from "./overview";
import { ShowcaseTranslations } from "./translations";
import { ShowcaseVariations } from "./variations";

export * from "./assets";
export * from "./csv";
export * from "./interactive";
export * from "./overview";
export * from "./translations";
export * from "./variations";
export * from "./zip";

if (!window.customElements.get("pap-showcase-assets")) window.customElements.define("pap-showcase-assets", ShowcaseAssets);
if (!window.customElements.get("pap-showcase-interactive")) window.customElements.define("pap-showcase-interactive", ShowcaseInteractive);
if (!window.customElements.get("pap-showcase-overview")) window.customElements.define("pap-showcase-overview", ShowcaseOverview);
if (!window.customElements.get("pap-showcase-translations")) window.customElements.define("pap-showcase-translations", ShowcaseTranslations);
if (!window.customElements.get("pap-showcase-variations")) window.customElements.define("pap-showcase-variations", ShowcaseVariations);
