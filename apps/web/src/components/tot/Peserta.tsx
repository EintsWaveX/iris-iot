/** Mode TOT, Peserta: which divisions take part, in the order picked (each is one group), how many accounts each has, and every account folded per group. */
import { useState } from "react";
import { ArrowCounterClockwiseIcon, CaretDownIcon, CopyIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { jamMenit } from "../../lib/app";
import { useTahanPergi } from "../../lib/unsaved";
import { DIVISI, type Divisi } from "../../lib/rights";
import type { Lang } from "../../lib/language";
import { pesertaTot, TOT_PER_KELOMPOK, type AturTot } from "../../lib/session/tot";
import { useJaga, type Jaga } from "../schedule/fokus";
import Badge from "../ui/Badge";
import Confirm from "../ui/Confirm";
import Stepper from "../ui/Stepper";
import type { Akun, CTot } from "./data";

const tulis = (a: AturTot) => `${a.divisi.join()}|${a.perKelompok}`;

function Atur({ c, lang, jaga }: { c: CTot; lang: Lang; jaga: React.RefObject<Jaga | null> }) {
    const { d, k } = c;
    /** My unsaved choice; null follows what is saved, also by a colleague. */
    const [draf, setDraf] = useState<AturTot | null>(null);
    const [busy, setBusy] = useState(false);
    const a = draf ?? d.atur;
    const kotor = draf !== null && tulis(draf) !== tulis(d.atur);
    const kunci = !c.boleh || d.adaSesi;
    const flip = (x: Divisi) =>
        setDraf({
            ...a,
            divisi: a.divisi.includes(x) ? a.divisi.filter((y) => y !== x) : [...a.divisi, x],
        });

    async function simpan(): Promise<boolean> {
        if (!a.divisi.length) {
            window.Toast?.show(k.needOne, "danger");
            return false;
        }
        setBusy(true);
        const ok = await c.kirim({ atur: a }, d.aktif ? k.aturSavedLive : k.aturSaved);
        setBusy(false);
        if (ok) {
            c.ubah((x) => ({ ...x, atur: a }));
            setDraf((x) => (x === a ? null : x));
        }
        return ok;
    }
    useTahanPergi(kotor);
    useJaga(jaga, kotor ? { body: k.unsaved, simpan } : null);

    return (
        <section className="card" aria-labelledby="tot-ps">
            <div className="card__head">
                <div>
                    <h2 id="tot-ps">{k.pesertaTitle}</h2>
                    <p className="small">{k.pesertaHint}</p>
                </div>
                <Badge tone="muted">{k.ringkas(a.divisi.length, a.divisi.length * a.perKelompok)}</Badge>
            </div>
            <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5">
                <div className="fld" role="group" aria-label={k.divisi}>
                    <span>{k.divisi}</span>
                    <div className="tot17-divs">
                        {DIVISI.map((x) => {
                            const i = a.divisi.indexOf(x) + 1;
                            return (
                                <button
                                    key={x}
                                    type="button"
                                    aria-pressed={i > 0}
                                    disabled={kunci || busy}
                                    onClick={() => flip(x)}
                                >
                                    {i > 0 && <i className="mono">{i}</i>}
                                    {x}
                                </button>
                            );
                        })}
                    </div>
                </div>
                <div className="fld" role="group" aria-label={k.perKelompok}>
                    <span>{k.perKelompok}</span>
                    {kunci ? (
                        <b>{a.perKelompok}</b>
                    ) : (
                        <Stepper
                            value={a.perKelompok}
                            min={1}
                            max={TOT_PER_KELOMPOK}
                            onChange={(n) => setDraf({ ...a, perKelompok: n })}
                            lang={lang}
                        />
                    )}
                </div>
            </div>
            {kotor && a.divisi.length > 0 && (
                <p className="small tot17-pra">
                    {a.divisi.map((x, i) => {
                        const nim = pesertaTot(a).filter((p) => p.divisi === x);
                        return (
                            <span key={x}>
                                {k.groupOf(i + 1, x)}{" "}
                                <span className="mono">
                                    {nim[0]!.nim} … {nim.at(-1)!.nim}
                                </span>
                            </span>
                        );
                    })}
                </p>
            )}
            {!a.divisi.length && <p className="fld__error">{k.needOne}</p>}
            {c.boleh && d.adaSesi && (
                <p className="small tot17-why">
                    <LockSimpleIcon aria-hidden="true" />
                    {k.aturRunning}
                </p>
            )}
            {c.boleh && (
                <div className="acts">
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!kotor || busy || kunci || !a.divisi.length}
                        aria-busy={busy || undefined}
                        onClick={() => void simpan()}
                    >
                        {k.saveAtur}
                    </button>
                    <button type="button" className="btn" disabled={!kotor || busy} onClick={() => setDraf(null)}>
                        <ArrowCounterClockwiseIcon aria-hidden="true" />
                        {k.resetAtur}
                    </button>
                </div>
            )}
        </section>
    );
}

function Grup({
    c,
    lang,
    divisi,
    nomor,
    rows,
    buka,
}: {
    c: CTot;
    lang: Lang;
    divisi: Divisi;
    /** 0: sits out. */ nomor: number;
    rows: Akun[];
    buka: boolean;
}) {
    const { k, d } = c;
    const masuk = rows.filter((a) => a.masuk).length;
    const ujung = d.akun.filter((a) => a.divisi === divisi && (nomor ? a.ikut : true));
    const salin = (nim: string) =>
        void (navigator.clipboard?.writeText(nim) ?? Promise.reject(new Error("clipboard"))).then(
            () => window.Toast?.show(k.copied(nim), "ok"),
            () => window.Toast?.show(k.copyFail, "danger"),
        );
    return (
        <details className="tot17-grp" open={buka || undefined}>
            <summary>
                <b>{nomor ? k.groupOf(nomor, divisi) : divisi}</b>
                <span className="mono small">
                    {ujung[0]?.nim} … {ujung.at(-1)?.nim}
                </span>
                <Badge tone={masuk ? "ok" : "muted"}>{nomor || masuk ? k.nIn(masuk) : k.tidakIkut}</Badge>
                <CaretDownIcon aria-hidden="true" />
            </summary>
            <ul>
                {rows.map((a) => (
                    <li key={a.nim}>
                        <button
                            type="button"
                            className="tot17-nim mono"
                            aria-label={k.copyNim(a.nim)}
                            onClick={() => salin(a.nim)}
                        >
                            {a.nim}
                            <CopyIcon aria-hidden="true" />
                        </button>
                        <span>{a.nama}</span>
                        <span className="small">
                            {a.masuk && a.masukPada
                                ? k.masuk(jamMenit(a.masukPada, lang))
                                : a.ikut
                                  ? k.belum
                                  : k.tidakIkut}
                        </span>
                        {c.boleh && a.masuk && (
                            <button
                                type="button"
                                className="btn btn--small"
                                aria-label={`${k.keluarkan} ${a.nim}`}
                                onClick={() => void c.kirim({ keluarkan: a.nim }, k.keluarDone(a.nim))}
                            >
                                {k.keluarkan}
                            </button>
                        )}
                    </li>
                ))}
            </ul>
        </details>
    );
}

function AkunTot({ c, lang }: { c: CTot; lang: Lang }) {
    const { d, k } = c;
    const [masuk, setMasuk] = useState(false);
    const [tanya, setTanya] = useState(false);
    const [busy, setBusy] = useState(false);
    const nMasuk = d.akun.filter((a) => a.masuk).length;
    const urut = [...d.atur.divisi, ...DIVISI.filter((x) => !d.atur.divisi.includes(x))];
    const grup = urut
        .map((x) => ({
            x,
            nomor: d.atur.divisi.indexOf(x) + 1,
            rows: d.akun.filter((a) => a.divisi === x && (!masuk || a.masuk)),
        }))
        .filter((g) => g.rows.length);
    async function semua() {
        setBusy(true);
        const ok = await c.kirim({ keluarkan: "semua" }, k.keluarAllDone);
        setBusy(false);
        if (ok) setTanya(false);
    }
    return (
        <section className="card" aria-labelledby="tot-ak">
            <div className="card__head">
                <div>
                    <h2 id="tot-ak">{k.akunTitle}</h2>
                    <p className="small">{k.akunHint}</p>
                </div>
                {c.boleh && (
                    <button type="button" className="btn btn--danger" disabled={!nMasuk} onClick={() => setTanya(true)}>
                        {k.keluarkanAll}
                    </button>
                )}
            </div>
            <div className="seg" role="group" aria-label={k.filter}>
                <button type="button" aria-pressed={!masuk} onClick={() => setMasuk(false)}>
                    {k.fAll} · {d.akun.length}
                </button>
                <button type="button" aria-pressed={masuk} onClick={() => setMasuk(true)}>
                    {k.fIn} · {nMasuk}
                </button>
            </div>
            {grup.length === 0 && <p className="small">{k.noneIn}</p>}
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 wide:grid-cols-2">
                {grup.map((g) => (
                    <Grup
                        key={`${g.x}${masuk}`}
                        c={c}
                        lang={lang}
                        divisi={g.x}
                        nomor={g.nomor}
                        rows={g.rows}
                        buka={masuk}
                    />
                ))}
            </div>
            {tanya && (
                <Confirm
                    title={k.keluarTitle}
                    body={k.keluarBody}
                    no={k.cancel}
                    yes={k.keluarkanAll}
                    danger
                    busy={busy}
                    lang={lang}
                    onNo={() => setTanya(false)}
                    onYes={() => void semua()}
                />
            )}
        </section>
    );
}

export default function Peserta({ c, lang, jaga }: { c: CTot; lang: Lang; jaga: React.RefObject<Jaga | null> }) {
    return (
        <>
            <Atur c={c} lang={lang} jaga={jaga} />
            <AkunTot c={c} lang={lang} />
        </>
    );
}
