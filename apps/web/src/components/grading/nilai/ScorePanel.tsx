import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CheckCircleIcon } from "@phosphor-icons/react";
import { emptyLeft, emptyParts, memberStatus } from "../../../lib/scores/entry";
import { namaAsisten } from "../../../lib/team/people";
import type { Lang } from "../../../lib/language";
import Badge from "../../ui/Badge";
import Drawer from "../../ui/Drawer";
import { jam } from "../../tp/shared";
import { S } from "../../console/strings";
import { l1Anggota, l1DariSistem, type NilaiLive } from "../../console/data";
import type { AsistenRef, NilaiAnggota, NilaiKelompok } from "../../console/types";
import PartGuide, { partName } from "./PartGuide";
import ScoreCell, { PICK } from "./ScoreCell";
import { sendGroup } from "./send";
import { SC } from "./scoreStrings";
import { tampil } from "../../../lib/session/group-number";
import Switch from "../../ui/Switch";

/**
 * How this Asisten enters scores: one Praktikan at a time (Per Orang), or
 * one value for every present member of a group (Sama Rata). It is their
 * own habit rather than session data, so it lives in this browser; the
 * inspector and the Tabel Nilai follow the same choice at once.
 */
type CaraNilai = "orang" | "rata";

const KEY = "iris-nilai-cara";
const EV = "iris-nilai-cara";
/** The choice on this page, for when storage is blocked. */
let terakhir: CaraNilai = "orang";

function baca(): CaraNilai {
    try {
        const v = window.localStorage.getItem(KEY);
        if (v === "rata" || v === "orang") return v;
    } catch {
        /* fall through */
    }
    return terakhir;
}

function useCaraNilai(): [CaraNilai, (v: CaraNilai) => void] {
    const [cara, setCara] = useState<CaraNilai>("orang");
    useEffect(() => {
        setCara(baca());
        const ikut = () => setCara(baca());
        window.addEventListener(EV, ikut);
        window.addEventListener("storage", ikut);
        return () => {
            window.removeEventListener(EV, ikut);
            window.removeEventListener("storage", ikut);
        };
    }, []);
    const ubah = (v: CaraNilai) => {
        terakhir = v;
        try {
            window.localStorage.setItem(KEY, v);
        } catch {
            /* storage blocked: the choice still holds on this page */
        }
        setCara(v);
        window.dispatchEvent(new Event(EV));
    };
    return [cara, ubah];
}

const STAGES = [
    ["TP", "TA"],
    ["D1", "D2", "D3", "D4"],
    ["L1", "L2"],
];
const first = (nama: string) => nama.split(" ")[0];

/**
 * One group's scores: Per praktikan fills one student at a time; Sama rata types one value for every
 * present member (a part where they differ shows ≠ and writes nothing until typed in). The guide explains the box in
 * focus. The way of filling is the Konsol inspector's shared choice (caraNilai).
 */
export default function ScorePanel({
    lang,
    group: g,
    blank,
    komponen,
    holder,
    canEdit,
    nilai,
    tpDari,
    startNim,
    onHadir,
    onClose,
}: {
    lang: Lang;
    group: NilaiKelompok;
    /** The group's blank counts for the L1 guide (live in the Konsol). */
    blank: { benar: number; total: number } | undefined;
    komponen: string[];
    holder: AsistenRef | undefined;
    canEdit: boolean;
    nilai: NilaiLive;
    tpDari: Set<string>;
    startNim?: string;
    /** The Hadir switch (asks first before zeroing real scores; the table owns that dialog). */
    onHadir: (a: NilaiAnggota, present: boolean) => void;
    onClose: () => void;
}) {
    const t = SC[lang];
    const ct = S[lang];
    const [cara, setCara] = useCaraNilai();
    const rata = cara === "rata";
    const [nim, setNim] = useState(
        startNim ?? g.anggota.find((a) => emptyParts(a, komponen, g.l1) > 0)?.nim ?? g.anggota[0]?.nim,
    );
    const [note, setNote] = useState("");
    const [cur, setCur] = useState<HTMLInputElement | null>(null);
    const [typed, setTyped] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const body = useRef<HTMLDivElement>(null);
    const a = g.anggota.find((x) => x.nim === nim) ?? g.anggota[0];
    const present = g.anggota.filter((x) => !x.absen);
    const sent = nilai.data?.terkirim[g.nomor];
    const left = emptyLeft(g, komponen);

    // each student (and each way of filling) starts on its first empty box, else its first open one
    useEffect(() => {
        const open = [...(body.current?.querySelectorAll<HTMLInputElement>("input.cell:not([readonly])") ?? [])];
        (open.find((x) => x.value === "") ?? open[0])?.focus();
    }, [nim, rata]);

    const val = (m: NilaiAnggota, c: string) => (c === "L1" ? l1Anggota(m, g.l1) : m.skor[c]);
    // Sama rata: who a part goes to (a TP from TP grading is graded there) and whether they agree now
    const takers = (c: string) => present.filter((m) => !(c === "TP" && tpDari.has(m.nim)));
    const common = (c: string) => {
        const v = new Set(takers(c).map((m) => val(m, c)));
        return v.size === 1 ? [...v][0] : undefined;
    };
    const mixed = (c: string) => new Set(takers(c).map((m) => val(m, c))).size > 1;

    function save(c: string, raw: string) {
        void (async () => {
            const r = rata
                ? await nilai.saveMany(
                      takers(c).map((m) => m.nim),
                      c,
                      raw,
                  )
                : await nilai.save(a.nim, c, raw);
            const holderName = namaAsisten(holder);
            if (r === "range") window.Toast?.show(ct.scoreRange, "danger");
            else if (r === "owner") window.Toast?.show(ct.notOwner(holderName), "danger");
            else if (r === "fail") window.Toast?.show(ct.fail, "danger");
        })();
    }

    const keys = g.anggota.map((m) => komponen.map((c) => nilai.states[`${m.nim}.${c}`])).flat();
    const saveState = keys.includes("saving") ? t.saving : keys.includes("error") ? t.saveFail : t.saved;
    const cPart = cur?.dataset.part ?? "";
    const st = memberStatus(a, komponen, g.l1);

    return (
        <Drawer
            open
            onClose={onClose}
            lang={lang}
            title={
                <span className="grp" style={{ "--g": `var(--group-${tampil(g.nomor)})` } as CSSProperties}>
                    <i />
                    {t.groupN(g.nomor)}
                </span>
            }
            sub={t.sub(holder ? namaAsisten(holder) : ct.notHeld, present.length)}
            tabs={
                <div className="ptabs" role="tablist" aria-label={t.cara}>
                    {(["orang", "rata"] as const).map((c) => (
                        <button key={c} type="button" role="tab" aria-selected={cara === c} onClick={() => setCara(c)}>
                            {c === "orang" ? t.perPraktikan : t.samaRata}
                        </button>
                    ))}
                </div>
            }
            foot={
                <>
                    <span className="saved">
                        <CheckCircleIcon aria-hidden="true" />
                        {saveState}
                    </span>
                    <span className="send">
                        {sent ? (
                            <span className="text-ok font-semibold text-[0.9rem]">{t.sent(jam(sent.pada))}</span>
                        ) : (
                            <>
                                <span className="text-warn font-semibold text-[0.9rem]">
                                    {left > 0 ? t.left(left) : t.ready}
                                </span>
                                {canEdit && (
                                    <button
                                        type="button"
                                        className="btn btn--primary"
                                        aria-disabled={left > 0 || busy || undefined}
                                        onClick={async () => {
                                            if (left > 0 || busy) return;
                                            setBusy(true);
                                            await sendGroup(ct, nilai, g.id, left);
                                            setBusy(false);
                                        }}
                                    >
                                        {t.kirim}
                                    </button>
                                )}
                            </>
                        )}
                    </span>
                </>
            }
        >
            <div ref={body} className="contents">
                {rata ? (
                    <div className="bar bar--group">
                        <p>
                            <span className="t-label mr-1">{t.masukKe}</span>
                            {present.map((m) => (
                                <span key={m.nim} className="py-1 px-3 rounded-pill bg-surface-2 font-semibold">
                                    {m.nama}
                                </span>
                            ))}
                        </p>
                        <p className="hint">
                            {present.length === g.anggota.length
                                ? t.allHere
                                : t.notHere(
                                      g.anggota
                                          .filter((m) => m.absen)
                                          .map((m) => m.nama)
                                          .join(", "),
                                  )}{" "}
                            {t.rataRule}
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="chips" role="tablist" aria-label={t.praktikan}>
                            {g.anggota.map((m) => (
                                <button
                                    key={m.nim}
                                    type="button"
                                    role="tab"
                                    className="chip"
                                    aria-selected={m.nim === a.nim}
                                    onClick={() => setNim(m.nim)}
                                >
                                    <span>{m.nama}</span>
                                    <span className="font-mono font-medium text-[0.85rem] leading-[normal] text-muted">
                                        {komponen.length - emptyParts(m, komponen, g.l1)}/{komponen.length}
                                    </span>
                                </button>
                            ))}
                        </div>
                        <div className="bar">
                            <div className="bar__id">
                                <p>
                                    <b>{a.nama}</b>
                                    <span className="mono">{a.nim}</span>
                                </p>
                                <p className="hint text-muted text-[0.85rem]">{t.barHint(first(a.nama))}</p>
                            </div>
                            <div className="flex items-center gap-5 ml-auto max-tablet:w-full max-tablet:justify-between max-tablet:gap-3">
                                <Switch checked={!a.absen} disabled={!canEdit} onChange={(on) => onHadir(a, on)} end>
                                    <span>{t.hadir}</span>
                                </Switch>
                                {st.kind === "absen" ? (
                                    <Badge tone="muted">{t.absen}</Badge>
                                ) : st.kind === "kurang" ? (
                                    <Badge tone="warn">
                                        {t.kurang} <span className="n">{st.empty}</span>
                                    </Badge>
                                ) : (
                                    <Badge tone="ok">{t.lengkap}</Badge>
                                )}
                                <span className="bar__total">
                                    <span>{t.total}</span>
                                    <b>{a.total}</b>
                                </span>
                            </div>
                        </div>
                    </>
                )}
                <div className="stages">
                    {STAGES.map((parts, i) => {
                        const ps = parts.filter((c) => komponen.includes(c));
                        const empty = ps.filter((c) =>
                            rata ? takers(c).some((m) => val(m, c) == null) : !a.absen && val(a, c) == null,
                        ).length;
                        return (
                            <section key={i} className="stage" aria-label={t.stages[i]}>
                                <header className="flex items-baseline justify-between gap-2 mb-2.5">
                                    <h3>{t.stages[i]}</h3>
                                    <span className={`count${empty ? "" : " count--done"}`}>
                                        <b>{empty}</b>
                                    </span>
                                </header>
                                <div className="boxes" style={{ "--n": ps.length } as CSSProperties}>
                                    {ps.map((c) => {
                                        const v = rata ? common(c) : val(a, c);
                                        const auto =
                                            c === "L1" && (rata ? takers(c).every(l1DariSistem) : l1DariSistem(a));
                                        const locked =
                                            !canEdit ||
                                            (rata
                                                ? takers(c).length === 0
                                                : a.absen || (c === "TP" && tpDari.has(a.nim)));
                                        const reason = !rata && c === "TP" && tpDari.has(a.nim) ? t.tpLock : "";
                                        return (
                                            <label
                                                key={`${rata}${a.nim}${c}`}
                                                className={`box${v == null && !locked ? " box--todo" : ""}${cPart === c ? " box--current" : ""}`}
                                            >
                                                <abbr
                                                    className="t-code no-underline cursor-help"
                                                    title={partName(lang, c)}
                                                >
                                                    {c}
                                                </abbr>
                                                <ScoreCell
                                                    lang={lang}
                                                    part={c}
                                                    label={`${c} ${partName(lang, c)}`}
                                                    value={v}
                                                    auto={auto}
                                                    readOnly={locked ? { reason } : undefined}
                                                    mode="box"
                                                    placeholder={rata && mixed(c) ? "≠" : "·"}
                                                    onCommit={(raw) => save(c, raw)}
                                                    flash={!rata && nilai.flash[`${a.nim}.${c}`]}
                                                    onNote={setNote}
                                                    onFocusBox={(el) => {
                                                        setTyped(null);
                                                        if (el) setCur(el);
                                                    }}
                                                    onDraft={setTyped}
                                                    onLast={() => {
                                                        const i = g.anggota.indexOf(a);
                                                        if (!rata && g.anggota[i + 1]) setNim(g.anggota[i + 1].nim);
                                                    }}
                                                />
                                                {auto && (
                                                    <span className="text-[0.75rem] text-muted">{t.otomatis}</span>
                                                )}
                                            </label>
                                        );
                                    })}
                                </div>
                            </section>
                        );
                    })}
                </div>
                <p className="cell-note" hidden={!note} aria-live="polite">
                    {note}
                </p>
                {cPart && (
                    <div className="guide" aria-live="polite">
                        <PartGuide
                            lang={lang}
                            part={cPart}
                            value={typed ? Number(typed) : rata ? common(cPart) : val(a, cPart)}
                            auto={
                                cPart === "L1" && (rata ? takers("L1").every(l1DariSistem) : l1DariSistem(a))
                                    ? (blank ?? null)
                                    : undefined
                            }
                            now={
                                rata
                                    ? t.now(
                                          takers(cPart)
                                              .map((m) => `${first(m.nama)} ${val(m, cPart) ?? "·"}`)
                                              .join(" · "),
                                      )
                                    : undefined
                            }
                            hint={rata ? undefined : t.enterNext}
                            onPick={(n) => cur?.dispatchEvent(new CustomEvent(PICK, { detail: n }))}
                        />
                    </div>
                )}
            </div>
        </Drawer>
    );
}
