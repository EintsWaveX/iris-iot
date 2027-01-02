/** What the PDF viewer asks of a document: loading pdf.js, the outline, a page's words and how often they match, and printing. */
import type { PDFDocumentProxy } from "pdfjs-dist";

export type Pdfjs = typeof import("pdfjs-dist");

let pdfjsReady: Promise<Pdfjs> | null = null;
export function loadPdfjs(): Promise<Pdfjs> {
    pdfjsReady ??= Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]).then(
        ([lib, worker]) => {
            lib.GlobalWorkerOptions.workerSrc = worker.default;
            return lib;
        },
    );
    return pdfjsReady;
}

export interface TocItem {
    title: string;
    page: number;
    depth: number;
}

/** The outline as a flat list with page numbers (entries without one are dropped). */
export async function readOutline(doc: PDFDocumentProxy): Promise<TocItem[]> {
    const outline = await doc.getOutline().catch(() => null);
    if (!outline) return [];
    const out: TocItem[] = [];
    const walk = async (items: typeof outline, depth: number) => {
        for (const it of items) {
            try {
                const dest = typeof it.dest === "string" ? await doc.getDestination(it.dest) : it.dest;
                const ref = dest?.[0];
                const page = ref && typeof ref === "object" ? (await doc.getPageIndex(ref)) + 1 : Number(ref) + 1;
                if (Number.isFinite(page)) out.push({ title: it.title, page, depth });
            } catch {
                /* an entry pointing nowhere is left out */
            }
            if (it.items?.length && depth < 2) await walk(it.items, depth + 1);
        }
    };
    await walk(outline, 0);
    return out;
}

/** A page's text, lower case, for Find. */
export async function pageText(doc: PDFDocumentProxy, n: number): Promise<string> {
    const pg = await doc.getPage(n);
    const tc = await pg.getTextContent();
    return tc.items
        .map((it) => ("str" in it ? it.str : ""))
        .join(" ")
        .toLowerCase();
}

export function countIn(text: string, q: string): number {
    let n = 0;
    for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + q.length)) n++;
    return n;
}

/** Marks each match of the query inside the text layer, just the matched
 *  letters (the text itself stays transparent over the picture). */
export function highlight(host: ParentNode, q: string) {
    host.querySelectorAll<HTMLElement>(".textLayer span").forEach((s) => {
        if (s.classList.contains("highlight")) return;
        const asli = s.dataset.asli ?? s.textContent ?? "";
        const low = asli.toLowerCase();
        if (!q || !low.includes(q)) {
            if (s.dataset.asli !== undefined) {
                s.textContent = asli;
                delete s.dataset.asli;
            }
            return;
        }
        s.dataset.asli = asli;
        const parts: Node[] = [];
        let at = 0;
        for (let i = low.indexOf(q); i >= 0; i = low.indexOf(q, i + q.length)) {
            if (i > at) parts.push(document.createTextNode(asli.slice(at, i)));
            const m = document.createElement("span");
            m.className = "highlight appended";
            m.textContent = asli.slice(i, i + q.length);
            parts.push(m);
            at = i + q.length;
        }
        if (at < asli.length) parts.push(document.createTextNode(asli.slice(at)));
        s.replaceChildren(...parts);
    });
}

/** Every page drawn once as an image, then the browser's print dialog for just those. */
export async function printPages(doc: PDFDocumentProxy, rot: number): Promise<void> {
    const box = document.createElement("div");
    box.className = "pdfv-print";
    const urls: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
        const pg = await doc.getPage(i);
        const base = pg.getViewport({ scale: 1, rotation: (pg.rotate + rot) % 360 });
        const vp = pg.getViewport({
            scale: 1600 / base.width,
            rotation: (pg.rotate + rot) % 360,
        });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        await pg.render({ canvas, viewport: vp }).promise;
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
        if (!blob) continue;
        const u = URL.createObjectURL(blob);
        urls.push(u);
        const img = document.createElement("img");
        img.src = u;
        img.alt = "";
        box.appendChild(img);
    }
    document.body.appendChild(box);
    await Promise.all(
        [...box.querySelectorAll("img")].map((im) =>
            im.complete ? null : new Promise((r) => im.addEventListener("load", r, { once: true })),
        ),
    );
    const root = document.documentElement;
    root.classList.add("pdfv-printing");
    const done = () => {
        root.classList.remove("pdfv-printing");
        box.remove();
        urls.forEach((u) => URL.revokeObjectURL(u));
    };
    window.addEventListener("afterprint", done, { once: true });
    window.print();
    // Browsers that never fire afterprint still clean up.
    window.setTimeout(() => {
        if (box.isConnected && !window.matchMedia("print").matches) done();
    }, 60_000);
}
