import { useEffect, useRef } from "react";
import { diJalan, type Isi } from "./zsh";

/** What stands in for something that is asked for once: it asks again until it is there, so a site that was just restarting
 *  leaves nothing waiting. Without messages, and never on top of a call that is still on its way or while nobody looks. Not for
 *  what useBerkala already repeats. */
export default function Memuat({ lagi }: { lagi(isi: Isi): void }) {
    const kini = useRef(lagi);
    kini.current = lagi;
    useEffect(() => {
        const t = setInterval(() => document.hidden || diJalan.n || kini.current({ diam: true }), 5_000);
        return () => clearInterval(t);
    }, []);
    return <p className="small">Memuat…</p>;
}
