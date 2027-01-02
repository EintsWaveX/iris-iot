/** One page in the viewer's strip of small pages, drawn when it comes into sight. */
import { useEffect, useRef } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

const THUMB_W = 116;

/** One page as a small picture in the contents panel, drawn when it scrolls into view. */
export default function Thumb({
    doc,
    n,
    ratio,
    label,
    current,
    onClick,
}: {
    doc: PDFDocumentProxy;
    n: number;
    ratio: number;
    label: string;
    current: boolean;
    onClick: () => void;
}) {
    const box = useRef<HTMLSpanElement>(null);
    const btn = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        const host = box.current;
        if (!host) return;
        let task: RenderTask | null = null;
        const io = new IntersectionObserver(async ([e]) => {
            if (!e?.isIntersecting || host.querySelector("canvas")) return;
            io.disconnect();
            const pg = await doc.getPage(n);
            const base = pg.getViewport({ scale: 1 });
            const vp = pg.getViewport({ scale: (THUMB_W * 2) / base.width });
            const canvas = document.createElement("canvas");
            canvas.width = Math.floor(vp.width);
            canvas.height = Math.floor(vp.height);
            task = pg.render({ canvas, viewport: vp });
            try {
                await task.promise;
                host.appendChild(canvas);
            } catch {
                /* the panel closed first */
            }
        });
        io.observe(host);
        return () => {
            io.disconnect();
            task?.cancel();
        };
    }, [doc, n]);
    useEffect(() => {
        if (current) btn.current?.scrollIntoView({ block: "nearest" });
    }, [current]);
    return (
        <button
            ref={btn}
            type="button"
            className="pdfv__thumb"
            aria-current={current ? "true" : undefined}
            aria-label={label}
            onClick={onClick}
        >
            <span
                ref={box}
                className="pdfv__thumbpage"
                style={{ width: THUMB_W, height: Math.round(THUMB_W * ratio) }}
                aria-hidden="true"
            />
            <span className="num">{n}</span>
        </button>
    );
}
