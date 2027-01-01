import { crc32, deflateRawSync } from "node:zlib";

/** A zip with deflated entries (a name ending in "/" is a folder), the kind a student's zip tool makes. */
export function deflatedZip(files: [string, string][]): Uint8Array<ArrayBuffer> {
    const enc = new TextEncoder();
    const body: Uint8Array[] = [];
    const central: Uint8Array[] = [];
    let off = 0;
    // `at` is where flag, method, crc, packed size, size and name length start: 6 in a local header, 8 in a central one.
    const header = (
        len: number,
        sig: number,
        at: number,
        name: Uint8Array,
        raw: Uint8Array,
        packed: number,
        dir: boolean,
    ) => {
        const v = new DataView(new ArrayBuffer(len));
        v.setUint32(0, sig, true);
        v.setUint16(4, 20, true);
        v.setUint16(at, 0x0800, true);
        v.setUint16(at + 2, dir ? 0 : 8, true);
        v.setUint32(at + 8, crc32(raw), true);
        v.setUint32(at + 12, packed, true);
        v.setUint32(at + 16, raw.length, true);
        v.setUint16(at + 20, name.length, true);
        return v;
    };
    for (const [nama, text] of files) {
        const name = enc.encode(nama);
        const raw = enc.encode(text);
        const dir = nama.endsWith("/");
        const data = dir ? new Uint8Array(0) : deflateRawSync(raw);
        body.push(new Uint8Array(header(30, 0x04034b50, 6, name, raw, data.length, dir).buffer), name, data);
        const c = header(46, 0x02014b50, 8, name, raw, data.length, dir);
        c.setUint16(6, 20, true);
        c.setUint32(42, off, true);
        central.push(new Uint8Array(c.buffer), name);
        off += 30 + name.length + data.length;
    }
    const parts = [...body, ...central];
    const size = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, size, true);
    end.setUint32(16, off, true);
    parts.push(new Uint8Array(end.buffer));
    const out = new Uint8Array(parts.reduce((a, b) => a + b.length, 0));
    let at = 0;
    for (const p of parts) {
        out.set(p, at);
        at += p.length;
    }
    return out;
}

/** proj/ (a folder), proj/main.py, proj/data/ä.txt, node_modules/x/index.js and ../evil.txt, as a student might zip them. */
export const codeZip = () =>
    deflatedZip([
        ["proj/", ""],
        ["proj/main.py", "print('halo IRIS')\n".repeat(20)],
        ["proj/data/ä.txt", "isi"],
        ["node_modules/x/index.js", "x"],
        ["../evil.txt", "slip"],
    ]);
