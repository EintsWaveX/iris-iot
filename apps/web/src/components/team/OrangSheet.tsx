/**
 * One person beside the list: position, status, SeeLabs account, password, rights, slots, attendance, pay and trail. The Tim
 * right edits; anyone may set their own SeeLabs account. A colleague's save arrives here while it is open and takes over
 * only what I did not touch. A head role someone holds is never saved: it becomes a handover the holder or an Admin decides.
 */
import { useState } from "react";
import { CheckCircleIcon, ProhibitIcon } from "@phosphor-icons/react";
import { jumlahkan, rupiah } from "../../lib/team/payments";
import { useTahanPergi } from "../../lib/unsaved";
import { HAK, STATUS_ORANG, bolehResetSandi, hakDasar, hakPenuh, isPencipta } from "../../lib/rights";
import { SLOT_MULAI } from "../../lib/schedule/timetable";
import { kodeKembali, sudahPergi } from "../../lib/team/assistant-code";
import { hakLabel, hariLabel, jabatanLabel, kategoriLabel, kelasLabel, statusOrangLabel } from "../../lib/labels";
import { potonganDari, type BayarData } from "../bayar/data";
import { B } from "../bayar/strings";
import Kehadiran from "../reports/Kehadiran";
import { useHadirOrang } from "../reports/hadir-orang";
import { H } from "../reports/hadirStrings";
import { J } from "../schedule/strings";
import BelumDisimpan from "../schedule/BelumDisimpan";
import Badge from "../ui/Badge";
import Confirm from "../ui/Confirm";
import Dialog from "../ui/Dialog";
import Field from "../ui/Field";
import { LencanaOrang, PeranBadge, StatusBadge } from "../ui/Lencana";
import { kategoriOf, kirim, tglWib, type Ctx, type OrangTim } from "./data";
import Hapus from "./Hapus";
import Jejak from "./Jejak";
import NamaKode, { namaKodeSah } from "./NamaKode";
import PilihJabatan, { pemegangLain } from "./PilihJabatan";
import { drafOrang, gabungOrang, kirimanOrang, setelHak } from "./orang-draf";
import Switch from "../ui/Switch";

export default function OrangSheet({
    p,
    c,
    bayar,
    onClose,
}: {
    p: OrangTim;
    c: Ctx;
    /** Only for whoever may see this person's pay. */ bayar: BayarData | null;
    onClose: () => void;
}) {
    const { data, t, lang, w, admin } = c;
    const sendiri = data.saya?.nim === p.nim;
    const kat = kategoriOf(data, p.nim);
    // The Pencipta's place in the lab is theirs to change.
    const tempat = admin && (!isPencipta(p) || sendiri);
    const penuh = hakPenuh(p);
    const lihatHak = sendiri || admin || data.saya?.hak.audit === true;

    const kini = drafOrang(p, kat);
    const [dasar, setDasar] = useState(kini);
    const [draf, setDraf] = useState(kini);
    if (JSON.stringify(kini) !== JSON.stringify(dasar)) {
        setDasar(kini);
        setDraf(gabungOrang(dasar, draf, kini));
    }
    const setel = (x: Partial<typeof draf>) => setDraf((d) => ({ ...d, ...x }));
    const kiriman = kirimanOrang(kini, draf);
    const kotor = Object.keys(kiriman).length > 0;
    const sah = !("nama" in kiriman || "kode" in kiriman) || namaKodeSah(data, draf, p.nim);
    const bentrok = pemegangLain(data, draf.jabatan, p.nim);
    const kodeBaru = sudahPergi(p.status) && !sudahPergi(draf.status) ? kodeKembali(p, data.orang) : null;

    const [busy, setBusy] = useState(false);
    const [tanya, setTanya] = useState<"pergi" | "sandi" | "hapus" | null>(null);
    const hadir = useHadirOrang(`nim=${encodeURIComponent(p.nim)}`);
    useTahanPergi(kotor);
    /** Leaves only when nothing is unsaved; otherwise it asks. */
    const tahan = () => {
        if (kotor) setTanya("pergi");
        return kotor;
    };
    const tutup = () => tahan() || onClose();

    /** Runs one action and says how it went; the page is read again either way, since a refusal means it was out of date. */
    async function jalankan(langkah: () => Promise<string | null>, berhasil: string) {
        setBusy(true);
        const galat = await langkah();
        setBusy(false);
        setTanya(null);
        window.Toast?.show(galat ?? berhasil, galat ? "danger" : "ok");
        c.muat();
        return !galat;
    }
    const simpan = () =>
        jalankan(() => kirim({ aksi: "ubah", nim: p.nim, ...kiriman }, t), t.saved).then((ok) => ok && onClose());
    const mintaSerah = () =>
        jalankan(async () => {
            // The other edits first, then the role is asked for.
            const { jabatan: _, ...lain } = kiriman;
            const galat = Object.keys(lain).length ? await kirim({ aksi: "ubah", nim: p.nim, ...lain }, t) : null;
            return galat ?? kirim({ aksi: "serah_minta", kategori: draf.jabatan, keNim: p.nim }, t);
        }, t.askSent).then((ok) => ok && onClose());

    const tombol = bentrok ? (
        <>
            <button type="button" className="btn" onClick={tutup}>
                {t.cancel}
            </button>
            <button type="button" className="btn" onClick={() => setel({ jabatan: "anggota" })}>
                {t.makeMember}
            </button>
            <button
                type="button"
                className="btn btn--primary"
                disabled={busy}
                aria-busy={busy || undefined}
                onClick={() => void mintaSerah()}
            >
                {t.ask}
            </button>
        </>
    ) : (
        <>
            {kotor && <Badge tone="warn">{t.unsaved}</Badge>}
            <button type="button" className="btn" onClick={tutup}>
                {t.close}
            </button>
            {(admin || sendiri) && (
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={busy || !kotor || !sah}
                    aria-busy={busy || undefined}
                    onClick={() => void simpan()}
                >
                    {t.save}
                </button>
            )}
        </>
    );

    const sejak = data.pemegang.find((h) => h.nim === p.nim)?.mulai;
    const slot = data.slotDaftar[(p.kode ?? "").toUpperCase()] ?? [];
    const upah =
        bayar &&
        jumlahkan(
            bayar.units.filter((u) => u.nimPenilai === p.nim),
            potonganDari(bayar, p.nim),
        );

    return (
        <>
            <Dialog
                open
                onClose={onClose}
                tahan={tahan}
                size="side"
                title={w.who(p.nim)}
                sub={jabatanLabel(kat, p.divisi, lang)}
                lang={lang}
                actions={<span className="acts items-center justify-end">{tombol}</span>}
            >
                <div className="ed org-sheet">
                    <p className="mchips ed__all">
                        <PeranBadge tier={p.tier} lang={lang} />
                        <LencanaOrang badges={p.badges} lang={lang} />
                        <StatusBadge status={p.status} lang={lang} />
                    </p>

                    <div className="ed__col">
                        {tempat ? (
                            <>
                                {!sudahPergi(p.status) && (
                                    <NamaKode c={c} nama={draf.nama} kode={draf.kode} nim={p.nim} onUbah={setel} />
                                )}
                                <PilihJabatan
                                    c={c}
                                    nilai={draf.jabatan}
                                    divisi={draf.divisi}
                                    bentrok={bentrok}
                                    hint={
                                        !kat || !sejak || draf.jabatan !== kat
                                            ? undefined
                                            : t.holdsSince(kategoriLabel(kat, lang), tglWib(sejak, lang))
                                    }
                                    onUbah={setel}
                                />
                                <div className="ed__sec">
                                    <b>{t.memberStatus}</b>
                                    <div className="seg" role="group" aria-label={t.memberStatus}>
                                        {STATUS_ORANG.map((s) => (
                                            <button
                                                key={s}
                                                type="button"
                                                aria-pressed={draf.status === s}
                                                onClick={() => setel({ status: s })}
                                            >
                                                {statusOrangLabel(s, lang)}
                                            </button>
                                        ))}
                                    </div>
                                    <p className="small">{kodeBaru ? t.codeBack(kodeBaru) : t.statusHint}</p>
                                </div>
                            </>
                        ) : (
                            kat && sejak && <p>{t.holdsSince(kategoriLabel(kat, lang), tglWib(sejak, lang))}</p>
                        )}

                        {admin || sendiri ? (
                            <Field label={t.seelabs} hint={t.seelabsHint}>
                                <input
                                    className="mono"
                                    value={draf.seelabs}
                                    placeholder={t.seelabsPh}
                                    maxLength={80}
                                    autoComplete="off"
                                    onChange={(e) => setel({ seelabs: e.target.value })}
                                />
                            </Field>
                        ) : (
                            <div className="ed__sec">
                                <b>{t.seelabs}</b>
                                <p className={p.seelabsAkun ? "mono" : "small"}>{p.seelabsAkun ?? t.notSet}</p>
                            </div>
                        )}

                        {p.punyaSandi !== undefined && (
                            <div className="ed__sec">
                                <b>{t.sandi}</b>
                                <div className="ed__row">
                                    <p className="small">
                                        {!p.punyaSandi
                                            ? t.sandiAwal
                                            : p.sandiSejak
                                              ? t.sandiSendiri(tglWib(p.sandiSejak, lang))
                                              : t.sandiSendiriLama}
                                    </p>
                                    {p.punyaSandi && bolehResetSandi(admin, sendiri, p) && (
                                        <button
                                            type="button"
                                            className="btn btn--small btn--danger"
                                            onClick={() => setTanya("sandi")}
                                        >
                                            {t.resetSandi}
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}

                        <section className="ed__sec">
                            <h3 className="h3">{t.colSlots}</h3>
                            {slot.length ? (
                                <ul className="org-log">
                                    {slot.map((s) => (
                                        <li key={`${s.hari}-${s.slot}`}>
                                            <b>
                                                {hariLabel(s.hari, lang)},{" "}
                                                <span className="mono">{SLOT_MULAI[s.slot]}</span>
                                            </b>
                                            <span className="small">
                                                {s.peran === "tetap" ? t.tetap : t.pengganti} ·{" "}
                                                {kelasLabel(s.kelas, lang)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="small">{t.noSlots}</p>
                            )}
                        </section>

                        {upah && (
                            <section className="ed__sec">
                                <h3 className="h3">{B[lang].drawerPay}</h3>
                                <dl className="figs org-upah">
                                    <div>
                                        <dt>{t.colEarned}</dt>
                                        <dd>{rupiah(upah.kotor)}</dd>
                                    </div>
                                    <div>
                                        <dt>{B[lang].reguler}</dt>
                                        <dd>{upah.reguler}</dd>
                                    </div>
                                    <div>
                                        <dt>{B[lang].internasional}</dt>
                                        <dd>{upah.internasional}</dd>
                                    </div>
                                </dl>
                            </section>
                        )}

                        {bolehResetSandi(admin, sendiri, p) && (
                            <button
                                type="button"
                                className="btn btn--small btn--danger justify-self-start"
                                onClick={() => setTanya("hapus")}
                            >
                                {t.remove}
                            </button>
                        )}
                    </div>

                    <div className="ed__col">
                        {lihatHak && (
                            <section className="ed__sec">
                                <h3 className="h3">{t.rights}</h3>
                                <p className="small">{penuh ? t.penuhHint : t.rightsShort}</p>
                                <ul className="org-hak">
                                    {HAK.map((k) => {
                                        const bawaan = hakDasar(p, k);
                                        const nilai = penuh ? true : (draf.hak[k] ?? bawaan);
                                        const isi = (
                                            <span>
                                                <b>{hakLabel(k, lang)}</b>
                                                <span className="small">
                                                    {t.right[k]}
                                                    {nilai === "own" && ` · ${t.ownOnly}`}
                                                    {k === "tim" && admin && !penuh && `. ${t.timFull}`}
                                                </span>
                                                {!penuh && nilai !== bawaan && (
                                                    <Badge tone="accent">{t.override}</Badge>
                                                )}
                                            </span>
                                        );
                                        return (
                                            <li key={k} data-hak={k}>
                                                {admin && !penuh ? (
                                                    <Switch
                                                        checked={nilai !== false}
                                                        onChange={(on) =>
                                                            setel({
                                                                hak: setelHak(p, draf.hak, k, on),
                                                            })
                                                        }
                                                        end
                                                    >
                                                        {isi}
                                                    </Switch>
                                                ) : (
                                                    <span
                                                        className="org-hak__ro"
                                                        data-on={nilai !== false || undefined}
                                                    >
                                                        {isi}
                                                        {nilai !== false ? (
                                                            <CheckCircleIcon aria-label={t.yes} />
                                                        ) : (
                                                            <ProhibitIcon aria-label={t.no} />
                                                        )}
                                                    </span>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>
                        )}
                        <section className="ed__sec">
                            <h3 className="h3">{H[lang].teamTitle}</h3>
                            <Kehadiran {...hadir} lang={lang} />
                        </section>
                        {lihatHak && (
                            <section className="ed__sec org-jejak">
                                <h3 className="h3">{t.trail}</h3>
                                <Jejak nim={p.nim} c={c} />
                            </section>
                        )}
                    </div>
                </div>
            </Dialog>
            {tanya === "pergi" && (
                <BelumDisimpan
                    lang={lang}
                    body={J[lang].unsavedBody(w.who(p.nim))}
                    busy={busy}
                    onStay={() => setTanya(null)}
                    onDiscard={onClose}
                    onSave={() => void (bentrok ? mintaSerah() : simpan())}
                />
            )}
            {tanya === "hapus" && (
                <Hapus
                    p={p}
                    c={c}
                    onAlumni={() => {
                        setel({ status: "alumni" });
                        setTanya(null);
                    }}
                    onGone={onClose}
                    onClose={() => setTanya(null)}
                />
            )}
            {tanya === "sandi" && (
                <Confirm
                    title={t.resetTitle}
                    body={t.resetBody(w.who(p.nim))}
                    no={t.cancel}
                    yes={t.resetSandi}
                    danger
                    busy={busy}
                    onYes={() =>
                        void jalankan(() => kirim({ aksi: "sandi_reset", nim: p.nim }, t), t.resetDone(w.who(p.nim)))
                    }
                    onNo={() => setTanya(null)}
                    lang={lang}
                />
            )}
        </>
    );
}
