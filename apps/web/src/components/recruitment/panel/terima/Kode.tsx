/** The three-letter codes of who is accepted: typed and checked here, and what the CaAs themselves choose from. */
import { useState } from "react";
import type { Lang } from "../../../../lib/kelas";
import { kodeLepas } from "../../../../lib/kode-asisten";
import { KODE_RE, usulKode, WANTED_MAX, type KodeCek } from "../../../../lib/recruitment/penerimaan";
import type { PnListResponse, PnRow } from "../../../../lib/recruitment/terima-api";
import Dialog from "../../../v2/Dialog";
import Field from "../../../v2/Field";
import SaveBar from "../../../v2/SaveBar";
import { bisaKode, diterima, drafKotor, jamWib, kodeKini, periksaKode, useKirim, type HalPn } from "./bantu";
import { TK } from "./terimaKata";
import { AturDialog } from "./Tutup";
import { Paged } from "../../../ui/Pager";

/** What is wrong with a code, naming who has it. */
function sebab(lang: Lang, d: PnListResponse, cek: Map<number, KodeCek>, id: number): string {
    const s = TK[lang].kode.salah,
        c = cek.get(id);
    if (!c?.problem) return "";
    if (c.problem === "dipakai")
        return s.dipakai(d.taken.find((x) => !x.pergi && x.kode === c.code)?.nama ?? "Asisten");
    return c.problem === "ganda"
        ? s.ganda(d.rows.find((r) => r.id !== id && cek.get(r.id)?.code === c.code)?.nama ?? "")
        : s[c.problem];
}

/** Whoever left and still has this code: it goes over once the accounts are made. */
function bekas(lang: Lang, d: PnListResponse, kode: string): string | undefined {
    const o = d.taken.find((x) => x.pergi && x.kode === kode);
    return (
        o &&
        TK[lang].kode[o.graduate ? "bekasLulus" : "bekas"](
            o.nama,
            kodeLepas(
                kode,
                d.taken.map((x) => x.kode),
            ),
        )
    );
}

/** The other codes this CaAs asked for, as the committee heard them. */
function Wanted({ lang, r, refresh, onClose }: { lang: Lang; r: PnRow; refresh(): void; onClose(): void }) {
    const t = TK[lang].kode,
        { sibuk, kirim } = useKirim(lang, refresh);
    const [isi, setIsi] = useState(r.wanted.join(", ")),
        [galat, setGalat] = useState("");
    async function simpan() {
        const wanted = isi.split(/[^A-Z]+/).filter(Boolean);
        if (wanted.length > WANTED_MAX || !wanted.every((k) => KODE_RE.test(k)))
            return setGalat(t.lainSalah(WANTED_MAX));
        if (await kirim("pn-wanted", { id: r.id, wanted }, t.lainDisimpan(r.nama))) onClose();
    }
    return (
        <Dialog
            open
            lang={lang}
            title={t.lainUntuk(r.nama)}
            sub={t.lainIsi}
            onClose={onClose}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {TK[lang].batal}
                    </button>
                    <button
                        type="submit"
                        form="pn-lain"
                        className="btn btn--primary"
                        disabled={sibuk}
                        aria-busy={sibuk || undefined}
                    >
                        {t.lainSimpan}
                    </button>
                </>
            }
        >
            <form
                id="pn-lain"
                noValidate
                onSubmit={(e) => {
                    e.preventDefault();
                    void simpan();
                }}
            >
                <Field label={t.lainLabel} error={galat}>
                    <input
                        className="mono"
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        value={isi}
                        onChange={(e) => {
                            setIsi(e.target.value.toUpperCase());
                            setGalat("");
                        }}
                    />
                </Field>
            </form>
        </Dialog>
    );
}

export default function Kode({ lang, d, boleh, draf, setDraf, refresh }: HalPn) {
    const t = TK[lang].kode,
        { sibuk, kirim } = useKirim(lang, refresh);
    const rows = diterima(d),
        cek = periksaKode(d, draf),
        kotor = drafKotor(d, draf),
        [atur, setAtur] = useState(false),
        [lain, setLain] = useState<PnRow | null>(null);
    const chosen = rows.filter((r) => r.chosen).length,
        days = d.aturan.proposeDays;
    /** What the server has for them; a proposal from the name is not kept yet. */
    const ada = (r: PnRow) => (r.saved ? r.code : null);
    const basi = (r: PnRow) => !!draf[r.id] && draf[r.id].dari !== ada(r) && draf[r.id].kode !== ada(r);
    const lepas = (ids: number[]) =>
        setDraf((x) => Object.fromEntries(Object.entries(x).filter(([id]) => !ids.includes(Number(id)))));
    const tulis = (r: PnRow, kode: string, coba?: string[]) =>
        setDraf((x) => ({ ...x, [r.id]: { kode, dari: x[r.id] ? x[r.id].dari : ada(r), coba } }));
    function usulkan(r: PnRow) {
        const kini = kodeKini(r, draf),
            coba = [...(draf[r.id]?.coba ?? []), kini];
        const lain = [...d.taken.map((x) => x.kode), ...rows.filter((x) => x !== r).map((x) => kodeKini(x, draf))];
        // Pressing it again goes on to the next one; after the last it starts over.
        const kode = usulKode(r.nama, new Set([...lain, ...coba])) ?? usulKode(r.nama, new Set(lain));
        if (kode) tulis(r, kode, kode === coba[0] ? [] : coba);
    }
    async function simpan() {
        const items = kotor.map((r) => ({ id: r.id, code: draf[r.id].kode, dari: draf[r.id].dari }));
        // Letters typed while it was being saved stay, on top of what is saved now.
        if (await kirim("pn-codes", { items }, t.disimpan))
            setDraf((x) =>
                Object.fromEntries(
                    Object.entries(x).flatMap(([id, v]) => {
                        const i = items.find((y) => y.id === Number(id));
                        return !i ? [[id, v]] : v.kode === i.code ? [] : [[id, { ...v, dari: i.code }]];
                    }),
                ),
            );
    }
    return (
        <>
            <section className="card">
                <p className="small">{t.jelas}</p>
                <div className="flex flex-wrap items-center gap-3">
                    <p data-pilih>
                        {d.chooseUntil
                            ? t.sampai(jamWib(d.chooseUntil, lang), chosen, rows.length)
                            : days && !d.diumumkan
                              ? t.nanti(days)
                              : t.ditutup}
                    </p>
                    {boleh && (
                        <button type="button" className="btn btn--small" onClick={() => setAtur(true)}>
                            {t.atur}
                        </button>
                    )}
                </div>
                <Paged items={rows} id="kode" size={10} lang={lang}>
                    {(hal) => (
                        <ul className="pan-pnkodes">
                            {hal.map((r) => {
                                const kode = kodeKini(r, draf),
                                    galat = sebab(lang, d, cek, r.id);
                                return (
                                    <li key={r.id}>
                                        <span className="grid gap-0.5 flex-1 min-w-40">
                                            <b>{r.nama}</b>
                                            <span className="small">
                                                {r.promotedNim
                                                    ? t.akun
                                                    : r.punya
                                                      ? (r.punya.status === "aktif" ? t.punya : t.kembali)(
                                                            t.status[r.punya.status] ?? r.punya.status,
                                                        )
                                                      : r.chosen
                                                        ? t.dipilih
                                                        : r.saved || draf[r.id]
                                                          ? r.nim
                                                          : t.dariNama}
                                                {r.wanted.length > 0 && ` · ${t.minta(r.wanted.join(", "))}`}
                                            </span>
                                        </span>
                                        {boleh && bisaKode(r) ? (
                                            <>
                                                <Field
                                                    label={t.kolom(r.nama)}
                                                    error={galat}
                                                    hint={galat ? undefined : bekas(lang, d, kode)}
                                                >
                                                    <input
                                                        maxLength={3}
                                                        autoComplete="off"
                                                        autoCapitalize="characters"
                                                        spellCheck={false}
                                                        value={kode}
                                                        onChange={(e) => tulis(r, e.target.value.toUpperCase())}
                                                    />
                                                </Field>
                                                <button
                                                    type="button"
                                                    className="btn btn--small"
                                                    aria-label={t.usulkanUntuk(r.nama)}
                                                    onClick={() => usulkan(r)}
                                                >
                                                    {t.usulkan}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn--small"
                                                    aria-label={t.lainUntuk(r.nama)}
                                                    onClick={() => setLain(r)}
                                                >
                                                    {t.lain}
                                                </button>
                                                {basi(r) && (
                                                    <div className="pan-pnbasi" role="status">
                                                        <span className="small">{t.basi(ada(r) ?? r.code ?? "")}</span>
                                                        <button
                                                            type="button"
                                                            className="btn btn--small"
                                                            onClick={() => lepas([r.id])}
                                                        >
                                                            {t.pakai(ada(r) ?? r.code ?? "")}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn--small"
                                                            onClick={() =>
                                                                setDraf((x) => ({
                                                                    ...x,
                                                                    [r.id]: { ...x[r.id], dari: ada(r) },
                                                                }))
                                                            }
                                                        >
                                                            {t.tetap(kode)}
                                                        </button>
                                                    </div>
                                                )}
                                            </>
                                        ) : (
                                            <>
                                                {galat && <p className="fld__error">{galat}</p>}
                                                <b className="mono">{kode}</b>
                                            </>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </Paged>
            </section>
            {boleh && kotor.length > 0 && (
                <SaveBar
                    busy={sibuk}
                    blocked={kotor.some((r) => cek.get(r.id)?.problem || basi(r))}
                    discard={t.buang}
                    onDiscard={() => setDraf(() => ({}))}
                    save={t.simpan}
                    onSave={() => void simpan()}
                >
                    {t.belumSimpan(kotor.length)}
                </SaveBar>
            )}
            {atur && (
                <AturDialog lang={lang} d={d} hanya={["proposeDays"]} segar={refresh} tutup={() => setAtur(false)} />
            )}
            {lain && <Wanted lang={lang} r={lain} refresh={refresh} onClose={() => setLain(null)} />}
        </>
    );
}
