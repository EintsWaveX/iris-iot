/** The code on screen: highlighted lines that a selection maps back into (CodeView), and the whole file as text (CodeArea). */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { detectLang, tokenize } from "../../../../lib/module/highlight";
import type { Celah, Rentang } from "../../../../lib/module/journal-code";

export interface Tanda {
    r: Rentang;
    c?: Celah;
    /** The praktikan's view: an empty blank with this number. */
    n?: number;
}
export interface Blok {
    r: Rentang;
    /** Where the button goes, inside the scroller. */
    x: number;
    y: number;
}
interface Potong {
    o: number;
    teks: string;
    kind?: string;
    celah?: Celah;
    isian?: number;
}

/** The file cut into lines of highlighted pieces, each knowing its offset, so a selection maps back to the text. */
function potongBaris(src: string, path: string, tanda: Tanda[]) {
    const batas = new Set(tanda.flatMap((m) => [m.r.awal, m.r.akhir]));
    const lines: Potong[][] = [[]];
    let o = 0;
    for (const tok of tokenize(src, path.endsWith(".py") ? "py" : detectLang(src))) {
        let mulai = 0;
        const cut = (akhir: number) => {
            if (akhir <= mulai) return;
            const at = o + mulai;
            const m = tanda.find((x) => x.r.awal <= at && at < x.r.akhir);
            const teks = tok.text.slice(mulai, akhir);
            const line = lines[lines.length - 1]!;
            const lalu = line.at(-1);
            if (m?.c && lalu?.celah === m.c)
                lalu.teks += teks; // one gap is one box, whatever it is made of
            else line.push({ o: at, teks, kind: tok.kind, celah: m?.c, isian: m?.n });
            mulai = akhir;
        };
        for (let i = 0; i < tok.text.length; i++) {
            if (tok.text[i] === "\n") {
                cut(i);
                lines.push([]);
                mulai = i + 1;
            } else if (batas.has(o + i) && i > mulai) cut(i);
        }
        cut(tok.text.length);
        o += tok.text.length;
    }
    return lines;
}

/** One end of the browser's selection as an offset into the file. */
function offsetDi(node: Node, off: number): number | null {
    const teks = node.nodeType === Node.TEXT_NODE;
    const el = teks ? node.parentElement : (node as Element);
    const own = el?.closest<HTMLElement>("[data-o]");
    if (own) return Number(own.dataset.o) + (teks ? off : off > 0 ? own.textContent!.length : 0);
    const line = el?.closest<HTMLElement>(".kline");
    const pieces = line ? [...line.querySelectorAll<HTMLElement>("[data-o]")] : [];
    const last = pieces.at(-1);
    if (!last) return null;
    return off === 0 ? Number(pieces[0]!.dataset.o) : Number(last.dataset.o) + last.textContent!.length;
}

export function CodeView({
    src,
    path,
    tanda,
    label,
    pilih,
    onPick,
    onBlok,
    onEnter,
    boxRef,
    children,
}: {
    src: string;
    path: string;
    tanda: Tanda[];
    label: string;
    pilih?: string | null;
    onPick?: (c: Celah) => void;
    /** Given = text can be marked: the view then has a caret, by mouse and by keyboard. */ onBlok?: (
        b: Blok | null,
    ) => void;
    onEnter?: (b: Blok | null) => void;
    boxRef?: RefObject<HTMLDivElement | null>;
    children?: ReactNode;
}) {
    const own = useRef<HTMLDivElement>(null);
    const box = boxRef ?? own;
    const lines = useMemo(() => potongBaris(src, path, tanda), [src, path, tanda]);
    const [utuh, setUtuh] = useState(0);
    /** What is marked at this moment. */
    const baca = useRef((): Blok | null => null);
    baca.current = () => {
        const s = window.getSelection();
        const el = box.current;
        if (!el) return null;
        if (!s?.rangeCount || s.isCollapsed || !el.contains(s.getRangeAt(0).commonAncestorContainer)) return null;
        const range = s.getRangeAt(0);
        let awal = offsetDi(range.startContainer, range.startOffset) ?? 0;
        let akhir = offsetDi(range.endContainer, range.endOffset) ?? 0;
        while (awal < akhir && /\s/.test(src[awal]!)) awal++;
        while (akhir > awal && /\s/.test(src[akhir - 1]!)) akhir--;
        if (akhir <= awal) return null;
        const rect = range.getBoundingClientRect();
        const host = el.getBoundingClientRect();
        return {
            r: { awal, akhir },
            x: Math.max(8, Math.min(rect.left - host.left, host.width - 200)) + el.scrollLeft,
            y: rect.bottom - host.top + el.scrollTop + 6,
        };
    };
    const bisa = !!onBlok;
    const tulisBlok = useRef(onBlok);
    tulisBlok.current = onBlok;
    useEffect(() => {
        if (!bisa) return;
        const el = box.current;
        let t: number | undefined;
        const on = () => {
            clearTimeout(t);
            t = window.setTimeout(() => tulisBlok.current?.(baca.current()), 120);
        };
        // contentEditable is only here for its caret: nothing may change the text.
        const jangan = (e: Event) => e.preventDefault();
        document.addEventListener("selectionchange", on);
        el?.addEventListener("beforeinput", jangan);
        return () => {
            clearTimeout(t);
            document.removeEventListener("selectionchange", on);
            el?.removeEventListener("beforeinput", jangan);
        };
    }, [bisa, utuh]);
    const caret = bisa
        ? {
              contentEditable: true,
              suppressContentEditableWarning: true,
              role: "textbox",
              "aria-multiline": true,
              "aria-readonly": true,
              inputMode: "none" as const,
              spellCheck: false,
              onCompositionEnd: () => setUtuh((n) => n + 1), // an input method writes past beforeinput: draw the code again
              onKeyDown: (e: KeyboardEvent) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  onEnter?.(baca.current());
              },
          }
        : {};
    return (
        <div className="min-w-0" key={utuh}>
            <div className="codev" ref={box} tabIndex={0} aria-label={label} {...caret}>
                {lines.map((items, i) => {
                    const c = items.find((x) => x.celah)?.celah;
                    return (
                        <div key={i} className="kline" data-n={i + 1} data-on={c && c.id === pilih ? "" : undefined}>
                            <span>
                                {items.map((x) =>
                                    x.celah ? (
                                        <mark
                                            key={x.o}
                                            data-o={x.o}
                                            aria-current={x.celah.id === pilih || undefined}
                                            onClick={() => onPick?.(x.celah!)}
                                        >
                                            {x.teks}
                                        </mark>
                                    ) : (
                                        <span
                                            key={x.o}
                                            data-o={x.o}
                                            className={x.isian ? "isian" : x.kind ? `tok--${x.kind}` : undefined}
                                        >
                                            {x.teks}
                                        </span>
                                    ),
                                )}
                                {items.length === 0 && " "}
                            </span>
                        </div>
                    );
                })}
                {children}
            </div>
        </div>
    );
}

/** The complete file as text: a textarea over the same highlighted lines, scrolled together. */
export function CodeArea({
    value,
    onChange,
    path,
    label,
    hint,
}: {
    value: string;
    onChange: (v: string) => void;
    path: string;
    label: string;
    hint: string;
}) {
    const lapis = useRef<HTMLDivElement>(null);
    const keluar = useRef(false);
    const lines = useMemo(() => potongBaris(value, path, []), [value, path]);
    return (
        <>
            <div className="codev codearea">
                <div className="absolute inset-0 overflow-hidden py-3" ref={lapis} aria-hidden="true">
                    {lines.map((items, i) => (
                        <div key={i} className="kline" data-n={i + 1}>
                            <span>
                                {items.map((x) => (
                                    <span key={x.o} className={x.kind ? `tok--${x.kind}` : undefined}>
                                        {x.teks}
                                    </span>
                                ))}
                                {items.length === 0 && " "}
                            </span>
                        </div>
                    ))}
                </div>
                <textarea
                    aria-label={label}
                    aria-describedby="kode-tab"
                    spellCheck={false}
                    autoCapitalize="off"
                    autoComplete="off"
                    wrap="off"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    onScroll={(e) => lapis.current?.scrollTo(e.currentTarget.scrollLeft, e.currentTarget.scrollTop)}
                    onKeyDown={(e) => {
                        if (e.key === "Escape") keluar.current = true;
                        else if (e.key !== "Tab") keluar.current = false;
                        else if (!e.shiftKey && !keluar.current) {
                            e.preventDefault();
                            const el = e.currentTarget;
                            const a = el.selectionStart;
                            onChange(`${value.slice(0, a)}  ${value.slice(el.selectionEnd)}`);
                            requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2));
                        }
                    }}
                    onBlur={() => (keluar.current = false)}
                />
            </div>
            <p className="small" id="kode-tab">
                {hint}
            </p>
        </>
    );
}
