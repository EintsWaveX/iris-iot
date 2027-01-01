/** The final list: everybody who passed Mengajar with what each stage came to, and who is not accepted after all. */
import { useState } from "react";
import { CaretDownIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/kelas";
import { ragu } from "../../../../lib/recruitment/penerimaan";
import type { PnAlasan, PnRow } from "../../../../lib/recruitment/terima-api";
import { useUrlText } from "../../../../lib/recruitment/url-state";
import Badge from "../../../v2/Badge";
import Dialog from "../../../v2/Dialog";
import StateView from "../../../v2/StateView";
import CaasLaci from "../caas/CaasLaci";
import { angka, NADA_VONIS } from "../cutting/CutTabel";
import { AturDialog } from "./Tutup";
import { diterima, jamWib, useKirim, type HalPn } from "./bantu";
import { TK } from "./terimaKata";
import { Paged } from "../../../ui/Pager";

const ALASAN: PnAlasan[] = ["Kuota", "Mundur", "Pleno", "Lain"];
const SARING = {
    semua: () => true,
    diterima: (r: PnRow) => r.decision === "terima",
    tidak: (r: PnRow) => r.decision === "tolak",
    ragu: (r: PnRow) => ragu(r.scores),
};
const VONIS = { lolos: 3, ragu: 2, cut: 1 };
const URUT = {
    nama: (r: PnRow) => r.nama,
    berkas: (r: PnRow) => r.scores.berkas,
    tes: (r: PnRow) => r.scores.tes,
    wawancara: (r: PnRow) => r.scores.wawancara,
    tubes: (r: PnRow) => r.scores.tubes,
    mengajar: (r: PnRow) => r.scores.mengajarVerdict && VONIS[r.scores.mengajarVerdict],
};
type Kolom = keyof typeof URUT;
const KOLOM = Object.keys(URUT) as Kolom[];

export default function Tinjau({ lang, d, rights, boleh, refresh }: HalPn) {
    const t = TK[lang].tinjau,
        { sibuk, kirim } = useKirim(lang, refresh);
    const [cari, setCari] = useUrlText("pq"),
        [saring, setSaring] = useState<keyof typeof SARING>("semua");
    const [urut, setUrut] = useState<{ k: Kolom; naik: boolean }>({ k: "nama", naik: true });
    const [tolak, setTolak] = useState<PnRow | null>(null),
        [target, setTarget] = useState(false),
        [laci, setLaci] = useState<number | null>(null);
    const kata = cari.trim().toLowerCase(),
        masuk = diterima(d).length,
        ambil = URUT[urut.k];
    const list = d.rows
        .filter((r) => SARING[saring](r) && (!kata || r.nama.toLowerCase().includes(kata) || r.nim.includes(kata)))
        .sort((a, b) => {
            const [x, y] = [ambil(a), ambil(b)];
            // Without a result last, whichever way it is sorted.
            if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
            return (typeof x === "string" ? x.localeCompare(String(y), "id") : x - Number(y)) * (urut.naik ? 1 : -1);
        });
    /** After the confirm a decision stands; after the announcement only who withdrew themselves can go, and come back. */
    const bisa = (r: PnRow) =>
        boleh && !r.promotedNim && (!d.terkunci || !r.hasil || (d.diumumkan && r.hasil === "lolos"));
    const putus = (r: PnRow, ke: PnRow["decision"], alasan: PnAlasan | null, undo?: () => void) =>
        kirim(
            "pn-decide",
            { id: r.id, decision: ke, reason: alasan, dari: ke === "terima" ? "tolak" : "terima" },
            ke === "terima" ? t.diterimaLagi(r.nama) : t.ditolak(r.nama),
            undo,
        );
    /** Every result in one line, where there is no room for the columns. */
    const ringkas = (r: PnRow) => {
        const s = r.scores,
            angkaan = (["berkas", "tes", "wawancara", "tubes"] as const).flatMap((k) =>
                s[k] === null
                    ? []
                    : [
                          `${t.kolom[k]} ${angka(s[k], lang)}${k === "wawancara" && s.wawancaraVerdict === "ragu" ? ` (${t.vonis.ragu})` : ""}`,
                      ],
            );
        return [...angkaan, ...(s.mengajarVerdict ? [`${t.kolom.mengajar} ${t.vonis[s.mengajarVerdict]}`] : [])].join(
            " · ",
        );
    };
    const nilai = (n: number | null) =>
        n === null ? <span className="small">{t.belum}</span> : <span className="mono">{angka(n, lang)}</span>;
    return (
        <>
            <p className="small">{t.jelas}</p>
            {d.mundur.length > 0 && (
                <p className="small pan-pnmundur">
                    {t.mundur(d.mundur.length)} <b>{d.mundur.join(", ")}</b>
                </p>
            )}
            {d.terkunci && !d.diumumkan && (
                <div className="gbanner">
                    <p>{t.terkunci(jamWib(d.terkunci.revealAt, lang))}</p>
                </div>
            )}
            <div className="card pan-pnangka">
                <dl className="figs">
                    <div>
                        <dt>{t.diterima}</dt>
                        <dd>{masuk}</dd>
                    </div>
                    <div>
                        <dt>{t.tidak}</dt>
                        <dd>{d.rows.length - masuk}</dd>
                    </div>
                    <div>
                        <dt>{t.target}</dt>
                        <dd>{d.aturan.quota}</dd>
                    </div>
                </dl>
                {boleh && (
                    <button type="button" className="btn" onClick={() => setTarget(true)}>
                        {t.ubahTarget}
                    </button>
                )}
            </div>
            <div className="fbar11">
                <label className="field field--grow">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <input
                        type="search"
                        placeholder={t.cari}
                        aria-label={t.cari}
                        value={cari}
                        onChange={(e) => setCari(e.target.value)}
                    />
                </label>
                <div className="seg seg--wrap" role="group" aria-label={t.saring}>
                    {(Object.keys(SARING) as (keyof typeof SARING)[]).map((k) => (
                        <button key={k} type="button" aria-pressed={saring === k} onClick={() => setSaring(k)}>
                            {t[k]}
                        </button>
                    ))}
                </div>
            </div>
            {list.length ? (
                <Paged items={list} id="tinjau" size={20} lang={lang}>
                    {(hal) => (
                        <div className="tw11">
                            <table className="tbl t11 pan-tbl pan-pntbl">
                                <thead>
                                    <tr>
                                        {KOLOM.map((k) => {
                                            const on = urut.k === k,
                                                nama = t.kolom[k];
                                            return (
                                                <th
                                                    key={k}
                                                    className={k === "nama" ? undefined : "num"}
                                                    aria-sort={
                                                        on ? (urut.naik ? "ascending" : "descending") : undefined
                                                    }
                                                >
                                                    <button
                                                        type="button"
                                                        className="sort11"
                                                        data-on={on || undefined}
                                                        data-asc={(on && urut.naik) || undefined}
                                                        title={t.urutkan(nama)}
                                                        onClick={() =>
                                                            setUrut({ k, naik: on ? !urut.naik : k === "nama" })
                                                        }
                                                    >
                                                        {nama}
                                                        <CaretDownIcon aria-hidden="true" />
                                                    </button>
                                                </th>
                                            );
                                        })}
                                        <th>{t.status}</th>
                                        {boleh && <th className="sr">{t.tolak}</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {hal.map((r) => (
                                        <tr key={r.id} data-henti={r.decision === "tolak" || undefined}>
                                            <td className="who">
                                                {rights?.candidates ? (
                                                    <button
                                                        type="button"
                                                        className="row11"
                                                        onClick={() => setLaci(r.id)}
                                                    >
                                                        <Nama r={r} />
                                                    </button>
                                                ) : (
                                                    <span className="row11">
                                                        <Nama r={r} />
                                                    </span>
                                                )}
                                                <span className="small min-[760px]:hidden max-[759px]:block max-[759px]:whitespace-normal">
                                                    {ringkas(r)}
                                                </span>
                                            </td>
                                            <td className="num">{nilai(r.scores.berkas)}</td>
                                            <td className="num">{nilai(r.scores.tes)}</td>
                                            <td className="num">
                                                {nilai(r.scores.wawancara)}
                                                {r.scores.wawancaraVerdict === "ragu" && (
                                                    <Badge tone="warn">{t.vonis.ragu}</Badge>
                                                )}
                                            </td>
                                            <td className="num">{nilai(r.scores.tubes)}</td>
                                            <td className="num">
                                                {r.scores.mengajarVerdict ? (
                                                    <Badge tone={NADA_VONIS[r.scores.mengajarVerdict]}>
                                                        {t.vonis[r.scores.mengajarVerdict]}
                                                    </Badge>
                                                ) : (
                                                    nilai(null)
                                                )}
                                            </td>
                                            <td className="status">
                                                <Badge tone={r.decision === "terima" ? "ok" : "muted"}>
                                                    {r.decision === "terima" ? t.diterima : t.tidak}
                                                </Badge>
                                                {r.reason && <span className="small">{t.alasan[r.reason]}</span>}
                                            </td>
                                            {boleh && (
                                                <td className="pan-pnaksi">
                                                    {bisa(r) && (
                                                        <button
                                                            type="button"
                                                            data-tindak
                                                            className="btn btn--small"
                                                            disabled={sibuk}
                                                            aria-label={t.sebut(
                                                                r.decision === "terima" ? t.tolak : t.terima,
                                                                r.nama,
                                                            )}
                                                            onClick={() =>
                                                                r.decision === "terima"
                                                                    ? setTolak(r)
                                                                    : void putus(r, "terima", null)
                                                            }
                                                        >
                                                            {r.decision === "terima" ? t.tolak : t.terima}
                                                        </button>
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Paged>
            ) : (
                <div className="pan-kosong">
                    <StateView kind="empty" title={t.takCocok} body={t.takCocokIsi} />
                </div>
            )}
            {tolak && (
                <TolakDialog
                    lang={lang}
                    r={tolak}
                    umum={d.diumumkan && !!tolak.hasil}
                    sibuk={sibuk}
                    tutup={() => setTolak(null)}
                    kirim={async (alasan) => {
                        await putus(tolak, "tolak", alasan, () => void putus(tolak, "terima", null));
                        setTolak(null);
                    }}
                />
            )}
            {target && (
                <AturDialog lang={lang} d={d} hanya={["quota"]} segar={refresh} tutup={() => setTarget(false)} />
            )}
            {laci !== null && rights && (
                <CaasLaci
                    lang={lang}
                    id={laci}
                    antrean={[]}
                    rights={rights}
                    canAdd={false}
                    onPindah={setLaci}
                    onTutup={() => setLaci(null)}
                    onUbah={refresh}
                />
            )}
        </>
    );
}

const Nama = ({ r }: { r: PnRow }) => (
    <>
        <b>{r.nama}</b>
        <span className="small mono">{[r.nim, r.kelas].filter(Boolean).join(" · ")}</span>
    </>
);

/** Why somebody is not accepted. Once announced only one reason is left: they withdrew themselves. */
function TolakDialog({
    lang,
    r,
    umum,
    sibuk,
    kirim,
    tutup,
}: {
    lang: Lang;
    r: PnRow;
    umum: boolean;
    sibuk: boolean;
    kirim(a: PnAlasan): void;
    tutup(): void;
}) {
    const t = TK[lang].tinjau,
        [alasan, setAlasan] = useState<PnAlasan | null>(umum ? "Mundur" : null);
    return (
        <Dialog
            open
            onClose={tutup}
            title={t.judulTolak(r.nama)}
            sub={umum ? t.tolakUmum : t.tolakIsi}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={tutup}>
                        {TK[lang].batal}
                    </button>
                    <button
                        type="button"
                        className="btn btn--danger"
                        disabled={!alasan || sibuk}
                        onClick={() => kirim(alasan!)}
                    >
                        {t.tolak}
                    </button>
                </>
            }
        >
            {!umum && (
                <fieldset className="pan-pnalasan">
                    <legend className="sr">{t.tolakIsi}</legend>
                    {ALASAN.map((a) => (
                        <label key={a}>
                            <input type="radio" name="alasan" checked={alasan === a} onChange={() => setAlasan(a)} />
                            {t.alasan[a]}
                        </label>
                    ))}
                </fieldset>
            )}
        </Dialog>
    );
}
