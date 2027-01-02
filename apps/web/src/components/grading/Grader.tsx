/**
 * Penilaian › grading one Praktikan's TP: the group's members along the
 * top, their file (from R2, through IRIS) on the left, and every question that NIM answers on the right. Each question
 * scores 0, ½ or Penuh in one press or any value in the box; the ring adds up live, out of 100, and a complete TP goes
 * into the session's TP column. J and K move between Praktikan. The grader is a history entry: Esc or the back button
 * goes back to the groups.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
    ArrowLeftIcon,
    CaretLeftIcon,
    CaretRightIcon,
    ChatTextIcon,
    ClockCounterClockwiseIcon,
} from "@phosphor-icons/react";
import { gantiLabel } from "../ui/PillGanti";
import Badge from "../ui/Badge";
import { useModal } from "../ui/Dialog";
import StateView from "../ui/StateView";
import HistoryDialog from "./HistoryDialog";
import PesanDialog from "./PesanDialog";
import { KS } from "./kabarStrings";
import { hakPenuh } from "../../lib/rights";
import { getJson, useMe } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/language";
import { kelompokLabel, modulLabel } from "../../lib/labels";
import { TPS } from "../tp/tpStrings";
import { inisial, usePaket } from "../tp/shared";
import { memberBadge } from "./derive";
import { PEN } from "./penilaianStrings";
import type { DetailPraktikan, GrupDinilai } from "./types";
import { Isi } from "./GraderSheet";

export default function Grader({
    lang,
    modul,
    grup,
    awal,
    onBack,
    onChanged,
}: {
    lang: Lang;
    modul: number;
    grup: GrupDinilai;
    awal: number;
    onBack: () => void;
    onChanged: () => void;
}) {
    const t = TPS[lang];
    const [i, setI] = useState(Math.min(awal, Math.max(0, grup.anggota.length - 1)));
    const m = grup.anggota[i];
    const ref = useRef<HTMLDialogElement>(null);
    useModal(ref, true, onBack);
    // The final set and its keys, once for the whole group.
    const paket = usePaket(modul).data?.paket ?? null;
    const poll = usePoll(
        () =>
            getJson<DetailPraktikan>(`/api/tp/praktikan?modul=${modul}&nim=${encodeURIComponent(m.nim)}`).then((d) =>
                d.ok ? d : null,
            ),
        60_000,
        !!m,
        ["tp"],
        0,
        `${modul}:${m?.nim}`,
    );
    const d = poll.data && poll.data.nim === m?.nim ? poll.data : null;
    // Kirim Pesan and Beri Perpanjangan: whoever grades this TP, the TP right (ASO) and Admins; the extension itself is the
    // TP right and Admins only.
    const me = useMe();
    const bolehKabar = me?.hak?.tp === true || (!!me?.tier && hakPenuh({ tier: me.tier, badges: me.badges ?? [] }));
    const [pesan, setPesan] = useState(false);
    const [riwayat, setRiwayat] = useState(false);

    const go = (step: number) => {
        const n = grup.anggota.length;
        if (!n) return;
        setI((x) => (x + step + n) % n);
    };
    useEffect(() => {
        const on = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement | null;
            if (el && /INPUT|TEXTAREA|SELECT/.test(el.tagName)) return;
            if (el?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.key === "j" || e.key === "J") {
                e.preventDefault();
                go(1);
            } else if (e.key === "k" || e.key === "K") {
                e.preventDefault();
                go(-1);
            }
        };
        window.addEventListener("keydown", on);
        return () => window.removeEventListener("keydown", on);
    });

    // The strip keeps the picked one in view when it scrolls sideways.
    const strip = useRef<HTMLUListElement>(null);
    useEffect(() => {
        strip.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }, [i]);

    if (!m) return null;
    const nameId = `gr-name-${m.nim}`;
    return (
        <div className="v2">
            <dialog
                ref={ref}
                className="ws-dlg grader"
                aria-labelledby={nameId}
                style={{ "--g": `var(--group-${(((grup.nomor || 1) - 1) % 10) + 1})` } as CSSProperties}
            >
                <div className="grader__in">
                    <header className="flex flex-wrap items-center gap-3">
                        <button type="button" className="btn" onClick={() => ref.current?.close()}>
                            <ArrowLeftIcon aria-hidden="true" />
                            {t.penilaian}
                        </button>
                        <span className="flex flex-wrap items-center gap-2">
                            <span className="mbadge" data-m={modul}>
                                TP {modulLabel(modul, lang)}
                            </span>
                            <span className="grp">
                                <i />
                                <b>{grup.nomor ? kelompokLabel(grup.nomor, lang) : t.tanpaKelompokH}</b>
                            </span>
                            {grup.klp && <Badge tone="muted">KLP {grup.klp}</Badge>}
                            {grup.ganti && <Badge tone="muted">{gantiLabel(grup.ganti, lang)}</Badge>}
                        </span>
                        <h2 className="sr" id={nameId}>
                            {m.nama}
                        </h2>
                        <button type="button" className="btn btn--ghost grader__hist" onClick={() => setRiwayat(true)}>
                            <ClockCounterClockwiseIcon aria-hidden="true" />
                            {PEN[lang].personHistory}
                        </button>
                        {(d?.boleh || bolehKabar) && (
                            <button type="button" className="btn btn--ghost grader__msg" onClick={() => setPesan(true)}>
                                <ChatTextIcon aria-hidden="true" />
                                {KS[lang].pesanBtn}
                            </button>
                        )}
                    </header>
                    <nav
                        className="grid grid-cols-[56px_minmax(0,1fr)_56px] gap-2 items-stretch"
                        aria-label={t.anggota}
                    >
                        <button
                            type="button"
                            className="gstrip__arrow"
                            aria-label={t.praktikanSebelum}
                            onClick={() => go(-1)}
                        >
                            <CaretLeftIcon aria-hidden="true" />
                        </button>
                        <ul className="gstrip__list" ref={strip}>
                            {grup.anggota.map((a, j) => {
                                const b = memberBadge(a, lang);
                                return (
                                    <li key={a.nim}>
                                        <button type="button" aria-current={j === i} onClick={() => setI(j)}>
                                            <span className="av">{inisial(a.nama)}</span>
                                            <b>{a.nama}</b>
                                            <Badge tone={b.tone}>{b.text}</Badge>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        <button
                            type="button"
                            className="gstrip__arrow"
                            aria-label={t.praktikanBerikut}
                            onClick={() => go(1)}
                        >
                            <CaretRightIcon aria-hidden="true" />
                        </button>
                    </nav>
                    {d ? (
                        <Isi
                            key={d.nim}
                            lang={lang}
                            modul={modul}
                            paket={paket}
                            d={d}
                            bolehKabar={bolehKabar}
                            go={go}
                            onSaved={() => {
                                poll.refresh();
                                onChanged();
                            }}
                        />
                    ) : (
                        <StateView kind="loading" title={PEN[lang].loadingTp} />
                    )}
                </div>
                {riwayat && (
                    <HistoryDialog
                        lang={lang}
                        modul={modul}
                        members={grup.anggota}
                        who={{ nim: m.nim, nama: m.nama }}
                        onClose={() => setRiwayat(false)}
                    />
                )}
                {pesan && (
                    <PesanDialog open onOpenChange={setPesan} lang={lang} modul={modul} nim={m.nim} nama={m.nama} />
                )}
            </dialog>
        </div>
    );
}
