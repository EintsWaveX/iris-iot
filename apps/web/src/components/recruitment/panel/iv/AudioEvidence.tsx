/**
 * The voice recording of one CaAs's Wawancara, for Penilaian to hear (the evidence behind the levels). The
 * parts play one after another in a single player; any part can be picked to jump to it. Fetched when the
 * details open (inside `.v2`); the audio itself streams from the gated iv-audio address, with seeking.
 */
import { useEffect, useRef, useState } from "react";
import type { Lang } from "../../../../lib/language";
import { isFail } from "../../../../lib/recruitment/client";
import { fetchIvAudio, lamaAudio, urlIvAudio, type IvAudioPart } from "../../../../lib/recruitment/interview/audio";
import { RK } from "./rekamStrings";

export default function AudioEvidence({ id, lang }: { id: number; lang: Lang }) {
    const w = RK[lang];
    const [parts, setParts] = useState<IvAudioPart[] | null>(null);
    const [fail, setFail] = useState(false);
    const [at, setAt] = useState(0);
    const auto = useRef(false);
    const el = useRef<HTMLAudioElement>(null);

    useEffect(() => {
        let live = true;
        setParts(null);
        setFail(false);
        void fetchIvAudio(id).then((r) => {
            if (!live) return;
            if (isFail(r)) setFail(true);
            else setParts(r.parts);
        });
        return () => {
            live = false;
        };
    }, [id]);

    // The next part starts by itself when the one before it ends.
    useEffect(() => {
        if (auto.current) void el.current?.play().catch(() => undefined);
    }, [at]);

    if (!parts && !fail) return null;
    const now = parts?.[at] ?? parts?.[0];
    return (
        <section className="card pan-rekaman">
            <div className="card__head">
                <h3>{w.title}</h3>
                {parts && parts.length > 0 && (
                    <span className="small num">
                        {w.total(parts.length, lamaAudio(parts.reduce((a, p) => a + p.ms, 0)))}
                    </span>
                )}
            </div>
            {!parts || !now ? (
                <p className="small">{fail ? w.loadFail : w.none}</p>
            ) : (
                <>
                    <audio
                        ref={el}
                        key={now.id}
                        controls
                        preload="metadata"
                        src={urlIvAudio(id, now.id)}
                        onPlay={() => (auto.current = true)}
                        onEnded={() => {
                            if (at < parts.length - 1) setAt(at + 1);
                        }}
                    />
                    {parts.length > 1 && (
                        <div className="flex flex-wrap gap-2" role="group" aria-label={w.title}>
                            {parts.map((p, i) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    className="chipbtn"
                                    aria-pressed={i === at}
                                    onClick={() => setAt(i)}
                                >
                                    {w.part(i + 1)} <span className="n">{lamaAudio(p.ms)}</span>
                                </button>
                            ))}
                        </div>
                    )}
                    <p className="small">{w.by(now.by)}</p>
                </>
            )}
        </section>
    );
}
