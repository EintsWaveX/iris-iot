/** The celebration when the accounts are made: a dark veil, the title rising, every code landing, confetti and a chime. No motion with reduced motion. */
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { calmMotion } from "../../../../lib/calm-motion";
import type { Lang } from "../../../../lib/kelas";
import type { PnAkun } from "../../../../lib/recruitment/terima-api";
import { burst, chime, makeShooter } from "../../reveal/fx";
import { TK } from "./terimaKata";
import { Paged } from "../../../ui/Pager";

export default function Rayakan({ lang, baru, onClose }: { lang: Lang; baru: PnAkun[]; onClose(): void }) {
    const t = TK[lang].akun;
    const root = useRef<HTMLDialogElement>(null),
        kanvas = useRef<HTMLCanvasElement>(null);
    // A modal dialog keeps the focus inside, gives it back afterwards and closes with Escape.
    useEffect(() => {
        root.current?.showModal();
    }, []);
    useEffect(() => {
        const timers: number[] = [];
        let hidup = true;
        const ctx = gsap.context(() => {
            if (calmMotion()) return;
            gsap.from(".pan-ray__isi > :is(h2, p)", {
                y: 28,
                opacity: 0,
                duration: 0.8,
                delay: 0.2,
                stagger: 0.2,
                ease: "expo.out",
            });
            gsap.from(".pan-ray li", {
                y: 22,
                opacity: 0,
                scale: 0.8,
                duration: 0.5,
                delay: 0.8,
                stagger: { each: 0.07, from: "random" },
                ease: "back.out(1.6)",
            });
        }, root);
        chime("terima");
        if (kanvas.current && !calmMotion())
            void makeShooter(kanvas.current).then((s) => {
                if (hidup) burst(s, "terima", timers);
            });
        return () => {
            hidup = false;
            timers.forEach((x) => window.clearTimeout(x));
            ctx.revert();
        };
    }, []);
    return (
        <dialog ref={root} className="pan-ray" aria-labelledby="pn-ray" onClose={onClose}>
            <canvas ref={kanvas} aria-hidden="true" />
            <div className="pan-ray__isi">
                <h2 id="pn-ray">{t.selamat}</h2>
                <p>{t.selamatIsi(baru.length)}</p>
                <Paged items={baru} id="rayakan" size={10} lang={lang}>
                    {(hal) => (
                        <ul>
                            {hal.map((b) => (
                                <li key={b.nim}>
                                    <b>{b.kode}</b>
                                    <span>{b.nama}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Paged>
                <button type="button" className="btn btn--primary btn--lg" onClick={() => root.current?.close()}>
                    {t.tutup}
                </button>
            </div>
        </dialog>
    );
}
