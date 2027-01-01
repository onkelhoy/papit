// English until a loaded language has the key, under `chat-input.`
const LABELS: Record<string, string> = {
    message: "Message",
    format: "Formatting",
    emoji: "Emoji",
    gif: "GIFs",
    attach: "Attach files",
    send: "Send",
    attachments: "Attachments",
    attached: "{name} attached",
    remove: "Remove {name}",
    removed: "{name} removed",
    refused: "{name} can't be attached here",
    suggestions: "Emoji suggestions",
    found: "{count} found",
    retry: "Try again",
    "emoji-search": "Find an emoji",
    "emoji-none": "No emoji found",
    "emoji-loading": "Loading emoji…",
    "emoji-error": "Couldn't load the emoji.",
    categories: "Emoji categories",
    recent: "Recently used",
    results: "Search results",
    smileys_emotion: "Smileys & emotion",
    people_body: "People & body",
    animals_nature: "Animals & nature",
    food_drink: "Food & drink",
    travel_places: "Travel & places",
    activities: "Activities",
    objects: "Objects",
    symbols: "Symbols",
    flags: "Flags",
    "gif-search": "Find a GIF",
    "gif-none": "No GIFs found",
    "gif-loading": "Loading GIFs…",
    "gif-error": "Couldn't load the GIFs.",
    "gif-pause": "Pause GIFs",
};

type Translate = (key: string, variables?: Record<string, any>) => string;

export function label(t: Translate, key: string, variables: Record<string, string | number> = {}): string {
    const scoped = `chat-input.${key}`;
    const text = t(scoped, variables);
    if (text !== scoped) return text;
    return (LABELS[key] ?? key).replace(/{(\w+)}/g, (_, name) => String(variables[name]));
}
