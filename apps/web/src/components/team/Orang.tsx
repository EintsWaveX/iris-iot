/** Tim, first tab: who holds each head role (and a handover that waits), then everyone with filters; a row opens the person. */
import { useMemo, useState } from "react";
import { ArrowRightIcon, HandshakeIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import { jamMenit } from "../../lib/app";
import { jumlahkan, rupiah } from "../../lib/team/payments";
import { DIVISI, isPencipta, KATEGORI, STATUS_ORANG, TIER, type StatusOrang, type Tier } from "../../lib/rights";
import { jabatanLabel, kategoriLabel, statusOrangLabel, tierLabel } from "../../lib/labels";
import { potonganDari, type BayarData } from "../bayar/data";
import Menu, { Baris } from "../reports/home/Menu";
import Badge from "../ui/Badge";
import { KodeOnline, LencanaOrang, PeranBadge, StatusBadge } from "../ui/Lencana";
import StateView from "../ui/StateView";
import { kategoriOf, kirim, namaJabatan, tglWib, type Ctx, type OrangTim, type Serah } from "./data";
import OrangSheet from "./OrangSheet";
import { Paged } from "../ui/Pager";

function SerahTerima({ s, c }: { s: Serah; c: Ctx }) {
    const { t, lang, w, data } = c;
    const [busy, setBusy] = useState(false);
    const jabatan = namaJabatan(s.kategori, lang);
    const milikku = s.dimintaOleh === data.saya?.nim;
    const pencipta = data.orang.some(
        (o) => (o.nim === s.dariNim || o.nim === s.keNim) && o.nim !== data.saya?.nim && isPencipta(o),
    );
    const putus = c.admin || s.dariNim === data.saya?.nim;
    async function kirimPutusan(body: Record<string, unknown>, berhasil: string) {
        setBusy(true);
        const galat = await kirim({ id: s.id, ...body }, t);
        setBusy(false);
        window.Toast?.show(galat ?? berhasil, galat ? "danger" : "ok");
        c.muat();
    }
    return (
        <section className="gbanner gbanner--warn org-serah" aria-label={t.handover}>
            <HandshakeIcon aria-hidden="true" />
            <p>
                <b>{t.handover}</b>
                <br />
                {t.handoverBody(w.who(s.dimintaOleh), jabatan, w.who(s.dariNim), w.who(s.keNim))}
                <br />
                <span className="small">
                    {t.handoverWait(
                        `${tglWib(s.dibuatPada, lang)}, ${jamMenit(s.dibuatPada, lang)}`,
                        w.kode(s.dariNim),
                    )}
                </span>
            </p>
            <div className="acts">
                {milikku ? (
                    <button
                        type="button"
                        className="btn"
                        disabled={busy}
                        onClick={() => void kirimPutusan({ aksi: "serah_batal" }, t.withdrawn)}
                    >
                        {t.withdraw}
                    </button>
                ) : (
                    putus && (
                        <button
                            type="button"
                            className="btn"
                            disabled={busy}
                            onClick={() => void kirimPutusan({ aksi: "serah_putus", terima: false }, t.declined)}
                        >
                            {t.decline}
                        </button>
                    )
                )}
                {putus && !pencipta && (
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busy}
                        onClick={() =>
                            void kirimPutusan(
                                { aksi: "serah_putus", terima: true },
                                t.accepted(jabatan, w.who(s.keNim), w.who(s.dariNim)),
                            )
                        }
                    >
                        {t.accept}
                    </button>
                )}
                {!putus && !milikku && <Badge tone="warn">{t.waiting(w.kode(s.dariNim))}</Badge>}
            </div>
        </section>
    );
}

function Jabatan({ c }: { c: Ctx }) {
    const { data, t, lang, w } = c;
    const menunggu = data.serahTerima.filter((s) => s.status === "menunggu");
    const kosong = KATEGORI.filter((k) => !data.pemegang.some((h) => h.kategori === k));
    return (
        <>
            {menunggu.map((s) => (
                <SerahTerima key={s.id} s={s} c={c} />
            ))}
            <section className="card" aria-labelledby="org-jab-h">
                <div className="card__head">
                    <div>
                        <h2 id="org-jab-h">{t.holders}</h2>
                        <p className="small">
                            {t.holdersShort} {c.admin && t.holdersHow}
                        </p>
                    </div>
                </div>
                <dl className="org-jab">
                    {KATEGORI.map((k) => {
                        const h = data.pemegang.find((x) => x.kategori === k);
                        const pindah = menunggu.find((s) => s.kategori === k);
                        const o = h && w.by.get(h.nim);
                        return (
                            h && (
                                <div key={k} data-jab={k}>
                                    <dt>{kategoriLabel(k, lang)}</dt>
                                    <dd>
                                        <span className="chip-a">{o?.kode ?? "?"}</span>
                                        <b>{o?.nama ?? h.nim}</b>
                                        <span className="small">{t.since(tglWib(h.mulai, lang))}</span>
                                        {pindah && (
                                            <Badge tone="warn">
                                                <ArrowRightIcon aria-hidden="true" />
                                                {t.toWhom(w.kode(pindah.keNim))}
                                            </Badge>
                                        )}
                                    </dd>
                                </div>
                            )
                        );
                    })}
                </dl>
                {kosong.length > 0 && (
                    <details className="teks11 org-kosong">
                        <summary>{t.vacantN(kosong.length)}</summary>
                        <p className="mchips">
                            {kosong.map((k) => (
                                <Badge key={k} tone="muted">
                                    {kategoriLabel(k, lang)}
                                </Badge>
                            ))}
                        </p>
                    </details>
                )}
            </section>
        </>
    );
}

/** Handbook order: the Inti, the Kepala, then each division's members. */
function urutan(c: Ctx, o: OrangTim): number {
    const k = kategoriOf(c.data, o.nim);
    return k ? KATEGORI.indexOf(k) : KATEGORI.length + 1 + DIVISI.indexOf(o.divisi as (typeof DIVISI)[number]);
}

const AWAL = { q: "", peran: "" as Tier | "", divisi: "", status: "" as StatusOrang | "" };

export default function Orang({ c, bayar }: { c: Ctx; bayar: BayarData | null }) {
    const { data, t, lang, w, admin } = c;
    const [f, setF] = useState(AWAL);
    const [buka, setBuka] = useState<string | null>(null);
    const saya = data.saya?.nim;
    const orang = buka ? w.by.get(buka) : undefined;
    /** Each scorer's gross this semester; everyone's, so for the Tim right only. */
    const kotor = useMemo(() => {
        if (!admin || !bayar) return null;
        return new Map(
            data.orang.map(({ nim }) => [
                nim,
                jumlahkan(
                    bayar.units.filter((u) => u.nimPenilai === nim),
                    potonganDari(bayar, nim),
                ).kotor,
            ]),
        );
    }, [admin, bayar, data.orang]);
    const cari = f.q.trim().toLowerCase();
    const baris = data.orang
        .filter(
            (o) =>
                (!f.peran || o.tier === f.peran) &&
                (!f.divisi || (o.divisi ?? "inti") === f.divisi) &&
                (!f.status || o.status === f.status) &&
                `${o.nama} ${o.kode ?? ""}`.toLowerCase().includes(cari),
        )
        .sort((a, b) => urutan(c, a) - urutan(c, b) || a.nama.localeCompare(b.nama));

    const saring = (
        label: string,
        semua: string,
        nilai: string,
        pilihan: { id: string; nama: string }[],
        set: (v: string) => void,
    ) => (
        <Menu label={label} value={pilihan.find((x) => x.id === nilai)?.nama ?? semua} set={!!nilai}>
            {(tutup) =>
                [{ id: "", nama: semua }, ...pilihan].map((x) => (
                    <Baris
                        key={x.id}
                        on={x.id === nilai}
                        onClick={() => {
                            set(x.id);
                            tutup();
                        }}
                    >
                        {x.nama}
                    </Baris>
                ))
            }
        </Menu>
    );

    return (
        <div className="org">
            <Jabatan c={c} />
            <div>
                <div className="fbar11">
                    <label className="field field--grow">
                        <MagnifyingGlassIcon aria-hidden="true" />
                        <input
                            type="search"
                            value={f.q}
                            placeholder={t.search}
                            aria-label={t.search}
                            onChange={(e) => setF({ ...f, q: e.target.value })}
                        />
                    </label>
                    <div className="seg" role="group" aria-label={t.role}>
                        {(["", ...TIER] as const).map((x) => (
                            <button
                                key={x}
                                type="button"
                                aria-pressed={f.peran === x}
                                onClick={() => setF({ ...f, peran: x })}
                            >
                                {x ? tierLabel(x, lang) : t.all}
                            </button>
                        ))}
                    </div>
                    {saring(
                        t.division,
                        t.allDiv,
                        f.divisi,
                        [{ id: "inti", nama: t.core }, ...DIVISI.map((d) => ({ id: d as string, nama: d as string }))],
                        (divisi) => setF({ ...f, divisi }),
                    )}
                    {saring(
                        t.status,
                        t.allStatus,
                        f.status,
                        STATUS_ORANG.map((s) => ({ id: s, nama: statusOrangLabel(s, lang) })),
                        (status) => setF({ ...f, status: status as StatusOrang | "" }),
                    )}
                </div>
                {baris.length ? (
                    <Paged items={baris} id="tim-orang" reset={[f]} size={20} lang={lang}>
                        {(hal) => (
                            <div className="tw11">
                                <table className="tbl t11">
                                    <thead>
                                        <tr>
                                            <th>{t.colAsisten}</th>
                                            <th>{t.colRole}</th>
                                            <th>{t.colBadges}</th>
                                            <th>{t.colStatus}</th>
                                            <th>{t.colSlots}</th>
                                            {kotor && <th>{t.colEarned}</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {hal.map((o) => (
                                            <tr
                                                key={o.nim}
                                                className="klik11"
                                                data-kode={o.kode}
                                                onClick={() => setBuka(o.nim)}
                                            >
                                                <td className="who">
                                                    {/* The press reaches the row. */}
                                                    <button
                                                        type="button"
                                                        className="org-row"
                                                        aria-label={t.openWho(w.who(o.nim))}
                                                    >
                                                        <KodeOnline
                                                            kode={o.kode}
                                                            saya={o.nim === saya}
                                                            terakhirAktif={o.terakhirAktif}
                                                            lang={lang}
                                                        />
                                                        <span>
                                                            <b>{o.nama}</b>
                                                            <span className="small">
                                                                {jabatanLabel(kategoriOf(data, o.nim), o.divisi, lang)}
                                                            </span>
                                                        </span>
                                                    </button>
                                                </td>
                                                <td>
                                                    <PeranBadge tier={o.tier} lang={lang} />
                                                </td>
                                                <td>
                                                    <span className="chips11">
                                                        {o.badges.length ? (
                                                            <LencanaOrang badges={o.badges} lang={lang} />
                                                        ) : (
                                                            <span className="muted">-</span>
                                                        )}
                                                    </span>
                                                </td>
                                                <td className="status">
                                                    <StatusBadge status={o.status} lang={lang} />
                                                </td>
                                                <td className="mono">
                                                    {data.slotMinggu[(o.kode ?? "").toUpperCase()] ?? 0}
                                                </td>
                                                {kotor && (
                                                    <td className="mono total">{rupiah(kotor.get(o.nim) ?? 0)}</td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Paged>
                ) : (
                    <div className="tw11">
                        <StateView
                            kind="empty"
                            title={t.empty}
                            action={
                                <button type="button" className="btn" onClick={() => setF(AWAL)}>
                                    {t.clear}
                                </button>
                            }
                        />
                    </div>
                )}
            </div>
            {orang && (
                <OrangSheet
                    key={orang.nim}
                    p={orang}
                    c={c}
                    bayar={admin || orang.nim === saya ? bayar : null}
                    onClose={() => setBuka(null)}
                />
            )}
        </div>
    );
}
