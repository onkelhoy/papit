// English until a loaded language has the key, under `text-editor.`
const LABELS: Record<string, string> = {
    toolbar: "Formatting",
    source: "Markdown",
    bold: "Bold",
    italic: "Italic",
    strike: "Strikethrough",
    code: "Code",
    paragraph: "Normal text",
    "heading-1": "Heading 1",
    "heading-2": "Heading 2",
    "heading-3": "Heading 3",
    "heading-4": "Heading 4",
    "heading-5": "Heading 5",
    "heading-6": "Heading 6",
    bullets: "Bulleted list",
    numbers: "Numbered list",
    quote: "Quote",
    codeblock: "Code block",
    rule: "Divider",
    indent: "Indent",
    outdent: "Outdent",
    undo: "Undo",
    redo: "Redo",
    link: "Link",
    unlink: "Remove link",
    "link-address": "Address",
    "link-text": "Text",
    "link-save": "Save",
    "link-invalid": "This isn't an address that can be linked to",
    on: "{name} on",
    off: "{name} off",
    "too-long": "Use at most {max} characters, it has {count} now",
};

type Translate = (key: string, variables?: Record<string, any>) => string;

export function label(t: Translate, key: string, variables: Record<string, string | number> = {}): string {
    const scoped = `text-editor.${key}`;
    const text = t(scoped, variables);
    if (text !== scoped) return text;
    return (LABELS[key] ?? key).replace(/{(\w+)}/g, (_, name) => String(variables[name]));
}
