/** RFC 4180 CSV: every field quoted, quotes doubled, CRLF line ends. */
export function toCSV(rows: string[][]) {
    return rows.map(row => row.map(field => `"${field.replace(/"/g, '""')}"`).join(",")).join("\r\n") + "\r\n";
}

/** Reads CSV as spreadsheets save it: optional quotes and BOM, `,` `;` or tab between fields (taken from the first line). */
export function parseCSV(text: string): string[][] {
    text = text.replace(/^\uFEFF/, "");
    const header = text.slice(0, text.search(/\r?\n|$/)).replace(/"[^"]*"/g, "");
    const separator = [";", "\t"].find(candidate => header.includes(candidate) && !header.includes(",")) ?? ",";

    const rows: string[][] = [];
    let row: string[] = [];
    let field = "";
    let quoted = false;
    const endRow = () => {
        row.push(field);
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
        field = "";
    };

    for (let i = 0; i < text.length; i++)
    {
        const char = text[i];
        if (quoted)
        {
            if (char !== '"') field += char;
            else if (text[i + 1] === '"') field += text[++i];
            else quoted = false;
        }
        else if (char === '"' && field === "") quoted = true;
        else if (char === separator)
        {
            row.push(field);
            field = "";
        }
        else if (char === "\n") endRow();
        else if (char !== "\r") field += char;
    }
    if (field !== "" || row.length > 0) endRow();

    return rows;
}
