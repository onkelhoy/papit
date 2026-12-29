const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let bit = 0; bit < 8; bit++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
    return n;
});

function crc32(bytes: Uint8Array) {
    let crc = 0xFFFFFFFF;
    for (const byte of bytes) crc = CRC[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
}

/** Little-endian record: `[value, byte size]` pairs. */
function record(...fields: [value: number, size: 2 | 4][]) {
    const view = new DataView(new ArrayBuffer(fields.reduce((sum, [, size]) => sum + size, 0)));
    let offset = 0;
    for (const [value, size] of fields)
    {
        if (size === 2) view.setUint16(offset, value, true);
        else view.setUint32(offset, value, true);
        offset += size;
    }
    return new Uint8Array(view.buffer);
}

/** A zip archive of text files, stored without compression. Keys are paths inside the archive. */
export function zip(files: Record<string, string>): Blob {
    const encoder = new TextEncoder();
    const parts: Uint8Array<ArrayBuffer>[] = [];
    const directory: Uint8Array<ArrayBuffer>[] = [];
    const size = (list: Uint8Array[]) => list.reduce((sum, part) => sum + part.length, 0);

    for (const path in files)
    {
        const name = encoder.encode(path);
        const data = encoder.encode(files[path]);
        // utf-8 names, stored, 1980-01-01, checksum, compressed and real size, name length, no extra field
        const shared: [number, 2 | 4][] = [[0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
        const offset = size(parts);

        parts.push(record([0x04034B50, 4], [20, 2], ...shared), name, data);
        directory.push(record([0x02014B50, 4], [20, 2], [20, 2], ...shared, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), name);
    }

    const count = Object.keys(files).length;
    const end = record([0x06054B50, 4], [0, 2], [0, 2], [count, 2], [count, 2], [size(directory), 4], [size(parts), 4], [0, 2]);
    return new Blob([...parts, ...directory, end], { type: "application/zip" });
}
