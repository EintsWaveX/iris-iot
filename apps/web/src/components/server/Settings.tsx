/**
 * Pengaturan: who and where this PC is, its diagnosis, Module 4's choices, where the hotspot comes from, the PC in detail
 * (folded, asked from the PC only when opened) and deleting it. Without the full right it reads, and only Module 4's
 * choices, which belong to whoever runs the session, can change.
 */
import { useEffect, useState, type FormEvent } from "react";
import { CaretRightIcon, PlayIcon, TrashIcon } from "@phosphor-icons/react";
import Dialog, { DialogActions } from "../ui/Dialog";
import Field from "../ui/Field";
import Lalu from "../ui/Lalu";
import Stepper from "../ui/Stepper";
import { durasiLabel, nil } from "../../lib/labels";
import type { Lang } from "../../lib/language";
import {
    AP_SUMBER,
    apSumberValid,
    BATAS_PC_RENTANG,
    hotspotMenyala,
    type ApSumber,
    type BatasPc,
} from "../../lib/pc/server-facts";
import BeaconHunt from "./BeaconHunt";
import { BERJALAN, kirim, sedangBerjalan, terakhirDari, type Detail } from "./data";
import JaringanHunt from "./JaringanHunt";
import type { PanelProps } from "./Overview";
import PcFull from "./PcFull";
import { S, pesan } from "./strings";
import TokenAsisten from "./TokenAsisten";

const ISIAN = ["nama", "lokasi", "penanggungJawab", "catatan"] as const;
type Isian = Record<(typeof ISIAN)[number], string>;
const DIAGS = [
    ["diag.ringkas", "dQuick"],
    ["diag.jaringan", "dNet"],
    ["diag.dmesg", "dKern"],
] as const;

/** Writes to this server's own address; a failure comes back as { ok: false }. */
const tulis = (id: number, method: "PATCH" | "DELETE", body?: object) =>
    fetch(`/api/server/${id}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
    })
        .then((x) => x.json() as Promise<{ ok: boolean; kode?: string }>)
        .catch(() => null);

function Identitas({ lang, id, data, refresh, bisa }: PanelProps) {
    const t = S[lang];
    const s = data.server;
    // Only what was typed: a field nobody touched keeps following the server, and is never sent back.
    const [ubah, setUbah] = useState<Partial<Isian>>({});
    const [busy, setBusy] = useState(false);
    const isi = Object.fromEntries(ISIAN.map((k) => [k, ubah[k] ?? s[k] ?? ""])) as Isian;
    const beda = Object.fromEntries(Object.entries(ubah).filter(([k, v]) => v.trim() !== (s[k as keyof Isian] ?? "")));
    // Saved: the server holds what was typed, so the fields follow it again and a colleague's later change is not sent back.
    useEffect(() => {
        if (Object.keys(ubah).length && !Object.keys(beda).length) setUbah({});
    });
    const ro = !bisa.full;
    const masukan = (k: keyof Isian, placeholder?: string) => ({
        value: isi[k],
        readOnly: ro,
        placeholder: ro ? nil(lang) : placeholder,
        onChange: (e: { target: { value: string } }) => setUbah({ ...ubah, [k]: e.target.value }),
    });

    async function simpan(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        const r = await tulis(id, "PATCH", beda);
        setBusy(false);
        if (!r?.ok) return window.Toast?.show(r ? pesan(t, r.kode) : t.fail, "danger");
        window.Toast?.show(t.saved, "ok");
        refresh();
    }

    return (
        <form className="card atur10__f" onSubmit={simpan} noValidate aria-labelledby="id-h">
            <h2 id="id-h" className="m-0 font-display font-bold text-[1.25rem]">
                {t.identity}
            </h2>
            {ro && <p className="note">{t.roTitle}</p>}
            <Field label={t.name} error={isi.nama.trim() ? undefined : t.none}>
                <input {...masukan("nama")} />
            </Field>
            <Field label={t.location} hint={ro ? undefined : t.locHint}>
                <input {...masukan("lokasi", t.locPh)} />
            </Field>
            <Field label={t.pic} hint={ro ? undefined : t.picHint}>
                <input {...masukan("penanggungJawab", t.picPh)} />
            </Field>
            <Field label={t.lan} hint={t.lanHint}>
                <input className="mono" value={s.alamatLan ?? ""} readOnly placeholder={nil(lang)} />
            </Field>
            <Field label={t.notes} hint={ro ? undefined : t.notesHint}>
                <textarea rows={3} {...masukan("catatan")} />
            </Field>
            {!ro && (
                <div className="acts justify-end">
                    <button
                        type="submit"
                        className="btn btn--primary"
                        disabled={busy || !isi.nama.trim() || !Object.keys(beda).length}
                        aria-busy={busy || undefined}
                    >
                        {t.save}
                    </button>
                </div>
            )}
        </form>
    );
}

function Diagnosis({ lang, id, data, refresh }: PanelProps) {
    const t = S[lang];
    const [diag, setDiag] = useState<(typeof DIAGS)[number][0]>("diag.ringkas");
    const info = data.server.infoSistem ?? {};
    const up = data.denyutTerakhir?.uptimeSec;
    const teks = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : nil(lang));
    const hasil = terakhirDari(data, diag);
    const jalan = sedangBerjalan(data, diag);
    return (
        <section className="card" aria-labelledby="dg-h">
            <div>
                <h2 id="dg-h" className="m-0 font-display font-bold text-[1.25rem]">
                    {t.agentDiag}
                </h2>
                <p className="small">{t.diagSub}</p>
            </div>
            <dl className="figs figs10s">
                {[
                    [t.sAgent, teks(info.protokol)],
                    [t.sUp, up ? durasiLabel(Math.floor(up / 60), lang) : nil(lang)],
                    [t.sSystem, teks(info.os)],
                    [t.sKernel, teks(info.kernel)],
                ].map(([l, v]) => (
                    <div key={l}>
                        <dt>{l}</dt>
                        <dd>{v}</dd>
                    </div>
                ))}
            </dl>
            <div className="acts">
                <div className="seg" role="group" aria-label={t.diagPick}>
                    {DIAGS.map(([a, k]) => (
                        <button key={a} type="button" aria-pressed={diag === a} onClick={() => setDiag(a)}>
                            {t[k]}
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    className="btn btn--small"
                    disabled={jalan}
                    aria-busy={jalan || undefined}
                    onClick={() => void kirim(id, diag, {}, lang, false).then(refresh)}
                >
                    <PlayIcon aria-hidden="true" />
                    {t.run}
                </button>
            </div>
            <p className="small" role="status">
                {jalan ? (
                    t.logWait
                ) : hasil ? (
                    <Lalu iso={hasil.selesaiPada ?? hasil.dimintaPada} lang={lang} fmt={t.logAt} />
                ) : (
                    t.neverRun
                )}
            </p>
            {hasil?.keluaran && (
                <pre className="out10 mono" tabIndex={0}>
                    {hasil.keluaran}
                </pre>
            )}
        </section>
    );
}

/** Where IRIS_IOT comes from (agent protocol 5): the router on the PC's LAN port, or the PC's own Wi-Fi radio. */
function HotspotSource({ lang, id, data, refresh }: { lang: Lang; id: number; data: Detail; refresh: () => void }) {
    const t = S[lang];
    const [busy, setBusy] = useState(false);
    const info = data.server.infoSistem ?? {};
    const sekarang = apSumberValid(info.apSumber) ? info.apSumber : null;
    const jalan = data.perintah.some((p) => p.aksi === "ap.sumber" && BERJALAN(p));
    const kunci =
        typeof info.protokol !== "number" || info.protokol < 5
            ? t.apSrcOld
            : hotspotMenyala(data.denyutTerakhir?.modeJaringan)
              ? t.apSrcBusy
              : null;

    async function pilih(sumber: ApSumber) {
        if (sumber === sekarang) return;
        setBusy(true);
        await kirim(id, "ap.sumber", { sumber }, lang, t.apSrcSent);
        setBusy(false);
        refresh();
    }

    return (
        <section className="card" aria-labelledby="hs-h">
            <div className="opt10">
                <span>
                    <h2 id="hs-h" className="m-0 font-display font-bold text-[1.25rem]">
                        {t.apSrcTitle}
                    </h2>
                    <span className="small">{t.apSrcSub}</span>
                </span>
                <div className="seg" role="group" aria-labelledby="hs-h">
                    {AP_SUMBER.map((s) => (
                        <button
                            key={s}
                            type="button"
                            aria-pressed={sekarang === s}
                            disabled={busy || jalan || !!kunci}
                            onClick={() => void pilih(s)}
                        >
                            {s === "kabel" ? t.apSrcKabel : t.apSrcWifi}
                        </button>
                    ))}
                </div>
            </div>
            <p className="small empty:hidden" role="status">
                {jalan
                    ? t.apSrcWait
                    : (kunci ?? (sekarang === "kabel" ? t.apSrcKabelHint : sekarang === "wifi" ? t.apSrcWifiHint : ""))}
            </p>
        </section>
    );
}

/** From where the gauges and the chart call a reading too high; one set for every PC. */
function BatasPeringatan({
    lang,
    id,
    batas,
    refresh,
}: {
    lang: Lang;
    id: number;
    batas: BatasPc;
    refresh: () => void;
}) {
    const t = S[lang];
    const [ubah, setUbah] = useState<Partial<BatasPc>>({});
    const [busy, setBusy] = useState(false);
    const isi = { ...batas, ...ubah };
    const beda = (Object.keys(batas) as (keyof BatasPc)[]).some((k) => isi[k] !== batas[k]);

    async function simpan() {
        setBusy(true);
        const r = await tulis(id, "PATCH", { batas: isi });
        setBusy(false);
        if (!r?.ok) return window.Toast?.show(r ? pesan(t, r.kode) : t.fail, "danger");
        window.Toast?.show(t.limitsSaved, "ok");
        refresh();
    }

    return (
        <section className="card" aria-labelledby="bt-h">
            <div>
                <h2 id="bt-h" className="m-0 font-display font-bold text-[1.25rem]">
                    {t.limits}
                </h2>
                <p className="small">{t.limitsSub}</p>
            </div>
            <div className="grid gap-4 tablet:grid-cols-3">
                {(
                    [
                        ["cpu", t.cpu, "%"],
                        ["suhu", t.temp, "°C"],
                        ["disk", t.disk, "%"],
                    ] as const
                ).map(([k, label, unit]) => (
                    <div key={k} className="grid justify-items-start gap-1" role="group" aria-label={label}>
                        <span className="small">{label}</span>
                        <Stepper
                            value={isi[k]}
                            min={BATAS_PC_RENTANG[k][0]}
                            max={BATAS_PC_RENTANG[k][1]}
                            unit={unit}
                            onChange={(v) => setUbah({ ...ubah, [k]: v })}
                            lang={lang}
                        />
                    </div>
                ))}
            </div>
            <div className="acts justify-end">
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={busy || !beda}
                    aria-busy={busy || undefined}
                    onClick={() => void simpan()}
                >
                    {t.save}
                </button>
            </div>
        </section>
    );
}

function Hapus({ lang, id, nama, onDeleted }: { lang: Lang; id: number; nama: string; onDeleted: () => void }) {
    const t = S[lang];
    const [ask, setAsk] = useState(false);
    const [ketik, setKetik] = useState("");
    const [busy, setBusy] = useState(false);
    async function hapus() {
        setBusy(true);
        const r = await tulis(id, "DELETE");
        setBusy(false);
        if (!r?.ok) return window.Toast?.show(r ? pesan(t, r.kode) : t.fail, "danger");
        window.Toast?.show(t.deleted(nama), "ok");
        onDeleted();
    }
    return (
        <section className="card danger10" aria-labelledby="dz-h">
            <div>
                <h2 id="dz-h" className="m-0 font-display font-bold text-[1.25rem]">
                    {t.delServer}
                </h2>
                <p className="small">{t.delBody}</p>
            </div>
            <button type="button" className="btn btn--danger" onClick={() => setAsk(true)}>
                <TrashIcon aria-hidden="true" />
                {t.delServer}
            </button>
            {ask && (
                <Dialog
                    open
                    onClose={() => setAsk(false)}
                    title={t.delAsk(nama)}
                    sub={t.delBody}
                    lang={lang}
                    actions={
                        <DialogActions
                            no={t.cancel}
                            onNo={() => setAsk(false)}
                            yes={t.del}
                            onYes={() => void hapus()}
                            busy={busy}
                            disabled={ketik.trim() !== nama}
                            danger
                        />
                    }
                >
                    <Field label={t.delType(nama)}>
                        <input
                            value={ketik}
                            autoComplete="off"
                            spellCheck={false}
                            onChange={(e) => setKetik(e.target.value)}
                        />
                    </Field>
                </Dialog>
            )}
        </section>
    );
}

export default function Settings(p: PanelProps & { onDeleted: () => void }) {
    const { lang, id, data, refresh, bisa } = p;
    const t = S[lang];
    const [rinci, setRinci] = useState(false);
    return (
        <>
            <div className="grid gap-5 items-start desktop:grid-cols-2">
                <Identitas {...p} />
                <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
                    {bisa.full && <Diagnosis {...p} />}
                    <section className="card" aria-labelledby="m4-h">
                        <div className="card__head">
                            <div>
                                <h2 id="m4-h">{t.m4Title}</h2>
                                <p className="small">{t.m4Sub}</p>
                            </div>
                        </div>
                        <JaringanHunt lang={lang} />
                        <BeaconHunt lang={lang} />
                        <TokenAsisten lang={lang} kartu />
                    </section>
                    {bisa.full && <HotspotSource lang={lang} id={id} data={data} refresh={refresh} />}
                    {bisa.full && <BatasPeringatan lang={lang} id={id} batas={data.batas} refresh={refresh} />}
                </div>
            </div>
            {bisa.full && (
                <>
                    <section className="card rinci10" aria-labelledby="ri-h">
                        <div>
                            <h2 id="ri-h" className="m-0 font-display font-bold text-[1.25rem]">
                                <button
                                    type="button"
                                    className="disc"
                                    aria-expanded={rinci}
                                    onClick={() => setRinci(!rinci)}
                                >
                                    <CaretRightIcon aria-hidden="true" />
                                    {t.rincian}
                                </button>
                            </h2>
                            <p className="small">{t.rincianSub}</p>
                        </div>
                        {rinci && <PcFull lang={lang} id={id} data={data} refresh={refresh} />}
                    </section>
                    <Hapus lang={lang} id={id} nama={data.server.nama} onDeleted={p.onDeleted} />
                </>
            )}
        </>
    );
}
