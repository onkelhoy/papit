import { ShowcaseAssets } from "./assets";
import { ShowcaseInteractive } from "./interactive";
import { ShowcaseOverview } from "./overview";
import { ShowcaseTranslations } from "./translations";
import { ShowcaseLanding } from "./landing";
import { ShowcaseStory } from "./story";

export * from "./assets";
export * from "./csv";
export * from "./interactive";
export * from "./overview";
export * from "./translations";
export * from "./landing";
export * from "./story";
export * from "./zip";

if (!window.customElements.get("pap-showcase-assets")) window.customElements.define("pap-showcase-assets", ShowcaseAssets);
if (!window.customElements.get("pap-showcase-interactive")) window.customElements.define("pap-showcase-interactive", ShowcaseInteractive);
if (!window.customElements.get("pap-showcase-overview")) window.customElements.define("pap-showcase-overview", ShowcaseOverview);
if (!window.customElements.get("pap-showcase-translations")) window.customElements.define("pap-showcase-translations", ShowcaseTranslations);
if (!window.customElements.get("pap-showcase-landing")) window.customElements.define("pap-showcase-landing", ShowcaseLanding);
if (!window.customElements.get("pap-showcase-story")) window.customElements.define("pap-showcase-story", ShowcaseStory);
