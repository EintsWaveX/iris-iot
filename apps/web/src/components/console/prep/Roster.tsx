/** Persiapan's Roster tab: the groups of one slot or makeup beside the semester's praktikan. Drag a name, or press it for "Pindahkan". */
import { useEffect, useState, type CSSProperties } from "react";
import {
    DndContext,
    MouseSensor,
    pointerWithin,
    useDroppable,
    useSensor,
    useSensors,
    type DragEndEvent,
} from "@dnd-kit/core";
import {
    DotsSixVerticalIcon,
    DotsThreeIcon,
    IdentificationBadgeIcon,
    LockSimpleIcon,
    MagicWandIcon,
    ShuffleIcon,
    WarningIcon,
    XIcon,
} from "@phosphor-icons/react";
import { KELOMPOK_NAMA, sejak } from "../../../lib/app";
import { KELOMPOK_MAKS } from "../../../lib/schedule/timetable";
import { jamServer } from "../../../lib/clock";
import type { Lang } from "../../../lib/language";
import { hariLabel, kelompokLabel } from "../../../lib/labels";
import {
    acak,
    isi,
    jumlah,
    kursiKosong,
    masuk,
    pindah,
    taruh,
    type Anggota,
    type Grup,
} from "../../../lib/session/preparation";
import DragLayer from "../../ui/DragLayer";
import Dialog from "../../ui/Dialog";
import Stepper from "../../ui/Stepper";
import { P } from "../prepStrings";
import { SL } from "../seelabs/strings";
import { PS } from "./persiapanStrings";
import KlpDialog from "./KlpDialog";
import RosterPool from "./RosterPool";
import Seret from "./Seret";
import type { Praktikan, Roster as Rosternya, Target } from "./useRoster";
import Switch from "../../ui/Switch";
import SaveBar from "../../ui/SaveBar";

const warna = (n: number) => ({ "--g": `var(--group-${((n - 1) % 5) + 1})` }) as CSSProperties;

export default function Roster({
    lang,
    r,
    target,
    label,
    alasan,
    berjalan,
}: {
    lang: Lang;
    r: Rosternya;
    target: Target;
    label: string;
    alasan: string | null;
    berjalan: boolean;
}) {
    const p = P[lang];
    const v = PS[lang];
    const [ucap, setUcap] = useState("");
    const [gerak, setGerak] = useState<Anggota | null>(null);
    const [tarik, setTarik] = useState<Anggota | null>(null);
    const [banding, setBanding] = useState(false);
    const [klp, setKlp] = useState(false);
    /** Who was just moved by a button: their row is a new element, and the focus goes with them. */
    const [fokus, setFokus] = useState<string | null>(null);
    useEffect(() => {
        if (!fokus) return;
        document.querySelector<HTMLElement>(`li[data-nim="${fokus}"] button`)?.focus();
        setFokus(null);
    }, [fokus]);
    const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 5 } }));
    const slot = target.jenis === "slot";
    const kunci = alasan !== null;
    const { grup, per } = r;
    if (!grup) return null;

    const daftar = r.daftar ?? [];
    const duduk = new Set(grup.flatMap((g) => g.members.map((m) => m.nim)));
    const diSini = (x: Praktikan) => slot && x.tempat?.hari === target.hari && x.tempat.slot === target.slot;
    /** Free: in no group here, and not seated in another slot (a makeup may take anyone). An asisten never is. */
    const bebas = daftar.filter((x) => !x.asisten && !duduk.has(x.nim) && (!slot || !x.tempat || diSini(x)));
    const kelas = slot ? target.kelas : null;

    function pindahkan(x: Anggota, ke: number) {
        const dari = grup!.find((g) => g.members.some((m) => m.nim === x.nim))!.nomor;
        const h = pindah(grup!, x.nim, ke, per);
        r.tulis(h.grup);
        setUcap(ke === 0 ? v.backToList(x.nama) : h.tukar ? v.swapped(x.nama, ke, dari) : v.placed(x.nama, ke));
        if (gerak) setFokus(x.nim);
        setGerak(null);
    }
    /** `nomor`: straight into that group (a new praktikan), else the first with room. */
    function masukkan(x: Anggota, nomor?: number) {
        const h = nomor ? { grup: taruh(grup!, x, nomor), nomor } : masuk(grup!, x, per);
        if (h) r.tulis(h.grup);
        if (h && !nomor) setFokus(x.nim);
        setUcap(h ? v.placed(x.nama, h.nomor) : p.allFull);
    }
    function isikan(baru: (g: Grup[], b: Praktikan[]) => Grup[], kata: string) {
        if (!kursiKosong(grup!, per)) return setUcap(p.noSeat);
        r.tulis(baru(grup!, bebas));
        setUcap(kata);
    }
    function lepaskan(e: DragEndEvent) {
        const x = tarik;
        setTarik(null);
        const di = e.over ? String(e.over.id) : null;
        if (!x || !di) return;
        const ke =
            di === "daftar"
                ? 0
                : di.startsWith("g")
                  ? Number(di.slice(1))
                  : (grup!.find((g) => g.members.some((m) => m.nim === di))?.nomor ?? 0);
        const dari = grup!.find((g) => g.members.some((m) => m.nim === x.nim))?.nomor ?? 0;
        if (ke === 0) return dari ? pindahkan(x, 0) : undefined;
        const baru = taruh(grup!, x, ke, di.startsWith("g") ? undefined : di);
        if (baru === grup) return;
        r.tulis(baru);
        setUcap(ke === dari ? "" : v.placed(x.nama, ke));
    }
    async function simpan(paksa = false) {
        const kode = await r.simpan(paksa);
        if (kode === "versi_berubah") return;
        setBanding(false);
        if (kode) return window.Toast?.show(p.errors[kode] ?? p.errors.gagal, "danger");
        setUcap(slot ? p.savedSlot(label) : p.savedDraft);
    }
    const siapa = r.bentrok?.versi?.nama ?? r.bentrok?.versi?.nim ?? p.someone;

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={pointerWithin}
            onDragStart={(e) => setTarik({ nim: String(e.active.id), nama: String(e.active.data.current?.nama ?? "") })}
            onDragCancel={() => setTarik(null)}
            onDragEnd={lepaskan}
        >
            {alasan && (
                <p className="gbanner">
                    <LockSimpleIcon aria-hidden="true" />
                    <span>{alasan}</span>
                </p>
            )}
            {berjalan && (
                <p className="gbanner">
                    <WarningIcon aria-hidden="true" />
                    <span>{v.running}</span>
                </p>
            )}
            {r.bentrok && (
                <div className="gbanner gbanner--warn" role="alert">
                    <WarningIcon aria-hidden="true" />
                    <p>
                        <b>
                            {p.clashWhy(siapa, r.bentrok.versi ? sejak(r.bentrok.versi.pada, lang, jamServer()) : "")}
                        </b>{" "}
                        <span>{p.clashTodo}</span>
                    </p>
                    <button type="button" className="btn btn--primary" onClick={() => setBanding(true)}>
                        {p.compareTitle}
                    </button>
                </div>
            )}
            <div className="rost">
                <div className="grid gap-4 content-start min-w-0">
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4 rounded-card border border-hairline bg-surface-1">
                        <div className="rbar__n" role="group" aria-label={p.groups}>
                            <span className="lbl">{p.groups}</span>
                            {kunci ? (
                                <b className="mono">{grup.length}</b>
                            ) : (
                                <Stepper
                                    value={grup.length}
                                    min={1}
                                    max={KELOMPOK_MAKS}
                                    onChange={(n) => r.tulis(jumlah(grup, n).grup)}
                                    lang={lang}
                                />
                            )}
                        </div>
                        <div className="rbar__n" role="group" aria-label={p.perGroup}>
                            <span className="lbl">{p.perGroup}</span>
                            {kunci ? (
                                <b className="mono">{per}</b>
                            ) : (
                                <Stepper value={per} min={1} max={8} onChange={r.aturPer} lang={lang} />
                            )}
                        </div>
                        {!kunci && (
                            <span className="rbar__acts">
                                <button
                                    type="button"
                                    className="btn"
                                    disabled={!bebas.length}
                                    onClick={() => isikan((g, b) => isi(g, b, per, kelas), p.autoFilled)}
                                >
                                    <MagicWandIcon aria-hidden="true" />
                                    {p.autoFill}
                                </button>
                                <button
                                    type="button"
                                    className="btn"
                                    disabled={!bebas.length}
                                    onClick={() => isikan((g, b) => acak(g, b, per, kelas), p.shuffled)}
                                >
                                    <ShuffleIcon aria-hidden="true" />
                                    {p.shuffleRest}
                                </button>
                                {slot && (
                                    <button type="button" className="btn" onClick={() => setKlp(true)}>
                                        <IdentificationBadgeIcon aria-hidden="true" />
                                        {SL[lang].matchBtn}
                                    </button>
                                )}
                            </span>
                        )}
                    </div>
                    <p className="small rsay">
                        <b>{p.inRoster(duduk.size)}</b>{" "}
                        <span role="status">
                            {ucap ||
                                `${kunci ? "" : `${v.dragHint} `}${slot ? v.weekly(hariLabel(target.hari, lang), target.slot) : v.draftOnce}`}
                        </span>
                    </p>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4 max-tablet:grid-cols-1">
                        {grup.map((g) => (
                            <Kelompok
                                key={g.nomor}
                                g={g}
                                per={per}
                                lang={lang}
                                slot={slot}
                                kunci={kunci}
                                onAktif={(aktif) => r.tulis(grup.map((x) => (x === g ? { ...g, aktif } : x)))}
                                onPindah={setGerak}
                            />
                        ))}
                    </div>
                </div>
                <RosterPool
                    lang={lang}
                    r={r}
                    bebas={bebas}
                    duduk={duduk}
                    kunci={kunci}
                    grup={grup}
                    onMasuk={masukkan}
                />
            </div>
            {r.perubahan > 0 && (
                <SaveBar
                    busy={r.sibuk}
                    discard={p.discard}
                    onDiscard={() => (r.buang(), setUcap(""))}
                    save={slot ? p.saveSlot(label) : p.saveDraft}
                    onSave={() => void simpan()}
                >
                    <b>{v.changes(r.perubahan)}</b> {v.unsavedIn(label)}
                </SaveBar>
            )}
            <DragLayer>
                {tarik && (
                    <div className="v2">
                        <div className="rm py-2.5 px-3.5 border border-accent bg-elevated text-text font-medium shadow-panel cursor-grabbing">
                            {tarik.nama}
                        </div>
                    </div>
                )}
            </DragLayer>
            {gerak && (
                <Dialog open onClose={() => setGerak(null)} title={v.moveTitle(gerak.nama)} sub={v.moveSub} lang={lang}>
                    <ul className="slotlist">
                        {grup.map((g) => {
                            const sini = g.members.some((m) => m.nim === gerak.nim);
                            return (
                                <li key={g.nomor}>
                                    <button
                                        type="button"
                                        className="slotrow"
                                        style={warna(g.nomor)}
                                        disabled={sini || !g.aktif}
                                        onClick={() => pindahkan(gerak, g.nomor)}
                                    >
                                        <span className="grp">
                                            <i />
                                            {kelompokLabel(g.nomor, lang)}
                                        </span>
                                        <b>{KELOMPOK_NAMA[g.nomor]}</b>
                                        <span className="small mono">
                                            {sini ? v.here : g.aktif ? `${g.members.length}/${per}` : v.off}
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                        <li>
                            <button type="button" className="slotrow text-danger" onClick={() => pindahkan(gerak, 0)}>
                                <XIcon aria-hidden="true" />
                                <b>{p.removeFrom}</b>
                                <span className="small">{v.toList}</span>
                            </button>
                        </li>
                    </ul>
                </Dialog>
            )}
            {banding && r.bentrok && (
                <Dialog
                    open
                    onClose={() => setBanding(false)}
                    title={p.compareTitle}
                    sub={p.compareHint}
                    size="wide"
                    lang={lang}
                    actions={
                        <>
                            <button type="button" className="btn" disabled={r.sibuk} onClick={() => void simpan(true)}>
                                {p.keepMine}
                            </button>
                            <button
                                type="button"
                                className="btn btn--primary"
                                onClick={() => (r.buang(), setBanding(false), setUcap(""))}
                            >
                                {p.takeLatest}
                            </button>
                        </>
                    }
                >
                    <Banding lang={lang} milik={grup} terbaru={r.bentrok.grup} siapa={siapa} />
                </Dialog>
            )}
            {klp && (
                <KlpDialog
                    lang={lang}
                    grup={grup}
                    daftar={daftar}
                    onTutup={() => setKlp(false)}
                    onPakai={(m) => r.tulis(grup.map((g) => (m.has(g.nomor) ? { ...g, klp: m.get(g.nomor)! } : g)))}
                />
            )}
        </DndContext>
    );
}

function Kelompok({
    g,
    per,
    lang,
    slot,
    kunci,
    onAktif,
    onPindah,
}: {
    g: Grup;
    per: number;
    lang: Lang;
    slot: boolean;
    kunci: boolean;
    onAktif: (a: boolean) => void;
    onPindah: (x: Anggota) => void;
}) {
    const p = P[lang];
    const { setNodeRef, isOver } = useDroppable({ id: `g${g.nomor}`, disabled: !g.aktif });
    const sisa = per - g.members.length;
    return (
        <article
            ref={setNodeRef}
            className="rg"
            data-g={g.nomor}
            data-off={g.aktif ? undefined : ""}
            data-over={isOver || undefined}
            style={warna(g.nomor)}
            aria-label={kelompokLabel(g.nomor, lang)}
        >
            <header className="rg__head">
                <div className="grid gap-1.5 min-w-0 mr-auto">
                    <div className="flex items-center gap-2.5">
                        <span className="grp">
                            <i />
                            {kelompokLabel(g.nomor, lang)}
                        </span>
                        <b>{KELOMPOK_NAMA[g.nomor]}</b>
                    </div>
                    <div className="flex items-center gap-2.5">
                        {g.klp && <span className="badge badge--muted">{SL[lang].klpChip(g.klp)}</span>}
                        <span className="mono small rg__n">
                            {g.members.length}/{per}
                        </span>
                    </div>
                </div>
                {slot && (
                    <Switch checked={g.aktif} disabled={kunci} onChange={onAktif}>
                        <span className="sr">{`${p.groupOn}: ${kelompokLabel(g.nomor, lang)}`}</span>
                    </Switch>
                )}
            </header>
            <ol className="rg__list">
                {g.members.map((m) => (
                    <Orang key={m.nim} m={m} kunci={kunci} onPindah={() => onPindah(m)} />
                ))}
            </ol>
            {!kunci && g.aktif && sisa > 0 && (
                <p className="small m-0 py-2.5 px-3 rounded-ctl border border-dashed border-hairline-strong text-center">
                    {p.dropHere(sisa)}
                </p>
            )}
        </article>
    );
}

function Orang({ m, kunci, onPindah }: { m: Anggota; kunci: boolean; onPindah: () => void }) {
    return (
        <Seret nim={m.nim} nama={m.nama} mati={kunci} jatuh className="rm">
            <button type="button" disabled={kunci} onClick={onPindah}>
                <DotsSixVerticalIcon className="rm__grip" aria-hidden="true" />
                <span className="rm__who">
                    <b>{m.nama}</b>
                    <span className="mono text-[0.8rem] text-muted">{m.nim}</span>
                </span>
                <DotsThreeIcon weight="bold" aria-hidden="true" />
            </button>
        </Seret>
    );
}

/** Both rosters side by side; a name that sits elsewhere in the other one is marked. */
function Banding({ lang, milik, terbaru, siapa }: { lang: Lang; milik: Grup[]; terbaru: Grup[]; siapa: string }) {
    const p = P[lang];
    const di = (g: Grup[]) => new Map(g.flatMap((x) => x.members.map((m) => [m.nim, x.nomor] as const)));
    const kolom = (g: Grup[], lain: Map<string, number>, judul: string) => (
        <section>
            <h3>{judul}</h3>
            <ul>
                {g.map((x) => (
                    <li key={x.nomor} style={warna(x.nomor)}>
                        <span className="grp">
                            <i />
                            {kelompokLabel(x.nomor, lang)}
                        </span>
                        <span className="grid gap-0.5 mt-1">
                            {x.members.length ? (
                                x.members.map((m) =>
                                    lain.get(m.nim) !== x.nomor ? (
                                        <mark key={m.nim}>{m.nama}</mark>
                                    ) : (
                                        <span key={m.nim}>{m.nama}</span>
                                    ),
                                )
                            ) : (
                                <span className="small">{p.compareEmpty}</span>
                            )}
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    );
    return (
        <div className="cmp2">
            {kolom(milik, di(terbaru), p.mine)}
            {kolom(terbaru, di(milik), p.latest(siapa))}
        </div>
    );
}
