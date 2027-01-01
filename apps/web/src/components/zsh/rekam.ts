/**
 * What the Inspeksi tab can show of this page: its console messages and API calls since the panel's code loaded. All of
 * it stays in this tab. Keys and passwords are masked before they are kept.
 */
export interface Pesan {
    id: number;
    pada: number;
    tingkat: "info" | "warn" | "error";
    isi: string;
}
interface Panggilan {
    id: number;
    metode: string;
    alamat: string;
    status: number;
    ms: number;
    ukuran: number;
    kirim: string;
    jawab: string;
}
const MAKS = 200;
let nomor = 0;
export const pesan: Pesan[] = [];
export const panggilan: Panggilan[] = [];
const pendengar = new Set<() => void>();
export const dengarRekam = (f: () => void): (() => void) => (pendengar.add(f), () => void pendengar.delete(f));
const tambah = <T>(d: T[], x: T) => {
    d.push(x);
    if (d.length > MAKS) d.shift();
    pendengar.forEach((f) => f());
};

const RAHASIA =
    /("[^"]*(?:sandi|password|token|kunci|kode|tiket|secret|cookie)[^"]*"\s*:\s*)("(?:[^"\\]|\\.)*"|[^\s,}\]]+)/gi;
export const samarkan = (teks: string): string => teks.replace(RAHASIA, '$1"••••"').slice(0, 4000);
/** An address may carry a key too (a ticket, a room). */
export const samarkanAlamat = (a: string): string =>
    a.replace(/([?&][^=&]*(?:token|kunci|kode|tiket|key|sandi)[^=&]*=)[^&]*/gi, "$1••••");

const teksDari = (x: unknown): string => {
    if (typeof x === "string") return x;
    if (x instanceof Error) return x.message;
    try {
        return JSON.stringify(x) ?? String(x);
    } catch {
        return String(x);
    }
};
export const catatPesan = (tingkat: Pesan["tingkat"], ...isi: unknown[]) =>
    tambah(pesan, {
        id: ++nomor,
        pada: Date.now(),
        tingkat,
        isi: samarkan(isi.map(teksDari).join(" ")),
    });

let terpasang = false;
export function pasangRekam(): void {
    if (terpasang) return;
    terpasang = true;
    for (const [nama, tingkat] of [
        ["log", "info"],
        ["info", "info"],
        ["warn", "warn"],
        ["error", "error"],
    ] as const) {
        const asli = console[nama].bind(console);
        console[nama] = (...isi: unknown[]) => (asli(...isi), catatPesan(tingkat, ...isi));
    }
    addEventListener("error", (e) => catatPesan("error", e.message));
    addEventListener("unhandledrejection", (e) => catatPesan("error", e.reason));

    const dicatat = (alamat: string) => alamat.startsWith("/api/") && !alamat.startsWith("/api/zsh/");
    // Calls from before this code loaded: the browser kept their address, status and time, not what was in them.
    for (const e of performance.getEntriesByType("resource") as PerformanceResourceTiming[]) {
        const u = new URL(e.name);
        if (u.origin === location.origin && dicatat(u.pathname))
            tambah(panggilan, {
                id: ++nomor,
                metode: "–",
                alamat: samarkanAlamat(u.pathname + u.search),
                status: e.responseStatus,
                ms: Math.round(e.duration),
                ukuran: e.encodedBodySize,
                kirim: "",
                jawab: "(sebelum panel dimuat: isinya tidak direkam)",
            });
    }
    const asli = window.fetch.bind(window);
    window.fetch = async (tujuan, opsi) => {
        const mulai = performance.now();
        const u = new URL(tujuan instanceof Request ? tujuan.url : String(tujuan), location.href);
        if (u.origin !== location.origin || !dicatat(u.pathname)) return asli(tujuan, opsi);
        const satu = (status: number, jawab: string, ukuran = 0) =>
            tambah(panggilan, {
                id: ++nomor,
                metode: opsi?.method ?? (tujuan instanceof Request ? tujuan.method : "GET"),
                alamat: samarkanAlamat(u.pathname + u.search),
                status,
                ms: Math.round(performance.now() - mulai),
                ukuran,
                kirim: typeof opsi?.body === "string" ? samarkan(opsi.body) : opsi?.body ? "(berkas)" : "",
                jawab,
            });
        try {
            const r = await asli(tujuan, opsi);
            // A copy, read beside the page's own reading; text only, a file is not kept.
            if (/json|text/.test(r.headers.get("content-type") ?? ""))
                void r
                    .clone()
                    .text()
                    .then(
                        (t) => satu(r.status, samarkan(t), t.length),
                        () => satu(r.status, ""),
                    );
            else satu(r.status, "(bukan teks)", Number(r.headers.get("content-length")) || 0);
            return r;
        } catch (e) {
            satu(0, (e as Error).message);
            throw e;
        }
    };
}

/** Reads a value by its path (`document.title`, `localStorage.theme`, `history.length`). The site's security policy lets no
 *  typed code run, on purpose; a path needs none. */
export function bacaJalur(jalur: string, akar: unknown = globalThis): string {
    const bagian = jalur.trim().match(/^[\w$]+(?:\.[\w$]+|\[\d+\])*$/) && jalur.trim().match(/[\w$]+/g);
    if (!bagian) throw new Error("hanya nama nilai, misalnya document.title");
    let v = akar;
    for (const b of bagian) v = (v as Record<string, unknown> | null | undefined)?.[b];
    const tag = (v as Element | null | undefined)?.tagName;
    return samarkan(typeof v === "function" ? "(fungsi)" : tag ? `<${tag.toLowerCase()}>` : teksDari(v));
}
