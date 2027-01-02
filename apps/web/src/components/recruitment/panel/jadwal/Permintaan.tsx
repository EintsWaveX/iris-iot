/** Plotting's change requests: who asks for which room and why, approved or declined with a note the CaAs reads. */
import { useState } from "react";
import { ArrowRightIcon } from "@phosphor-icons/react";
import { jamServer } from "../../../../lib/clock";
import { isFail, recPost, type RecFail } from "../../../../lib/recruitment/client";
import { seatsLeft } from "../../../../lib/recruitment/slots";
import type { BoardRequest } from "../../../../lib/recruitment/types";
import Pager, { NOUN, usePager } from "../../../ui/Pager";
import Badge from "../../../ui/Badge";
import Field from "../../../ui/Field";
import StateView from "../../../ui/StateView";
import { saat } from "../../waktu";
import SetelanDialog from "../SetelanDialog";
import { bilang, depan, hariSingkat, type TabProps } from "./bantu";
import { PL } from "./plotStrings";

/** Somebody else, the CaAs or the clock was first; after any other refusal nothing was decided and the press may be tried again. */
const didahului = (x: RecFail) => ["status_salah", "tidak_ditemukan", "lewat_batas"].includes(x.kode);

export default function Permintaan({ lang, data, refresh }: Omit<TabProps, "stage">) {
    const t = PL[lang],
        m = t.minta;
    const [tolak, setTolak] = useState<BoardRequest | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const buka = data.requests.filter((r) => r.status === "open"),
        putus = data.requests.filter((r) => r.status !== "open");
    const pg = usePager(buka, { id: "plotting-permintaan", size: 10 });
    const ruang = (id: number | null) => data.slots.find((s) => s.id === id);

    const kirim = async (r: BoardRequest, isi: { approve: boolean; over?: boolean; note?: string }) => {
        setSibuk(true);
        const x = await recPost<{ ok: true }>("slot-decide", { id: r.id, ...isi });
        setSibuk(false);
        refresh();
        return isFail(x) ? x : null;
    };
    async function setujui(r: BoardRequest, over: boolean) {
        const salah = await kirim(r, { approve: true, over });
        if (!salah) return bilang(t.papan.dipindah(depan(r.nama), ruang(r.toSlot)?.room ?? ""));
        bilang(salah.kode === "penuh" ? m.baruPenuh : didahului(salah) ? m.didahului : t.gagal, "danger");
    }
    const tempat = (id: number | null) => {
        const s = ruang(id);
        return (
            <span>
                <b>{s?.room ?? "-"}</b>
                {s && <small>{hariSingkat(s.startsAt, lang)}</small>}
            </span>
        );
    };
    return (
        <section className="card">
            {buka.length ? (
                <ul className="pan-minta">
                    {pg.rows.map((r) => {
                        const ke = ruang(r.toSlot),
                            sisa = ke ? seatsLeft(ke, ke.taken) : 0,
                            mulai = !ke || Date.parse(ke.startsAt) <= jamServer();
                        return (
                            <li key={r.id}>
                                <span>
                                    <b>{r.nama}</b>
                                    <small className="num">{r.nim}</small>
                                </span>
                                <span className="pan-pindah">
                                    {tempat(r.fromSlot)}
                                    <ArrowRightIcon aria-hidden="true" />
                                    {tempat(r.toSlot)}
                                    {mulai ? (
                                        <Badge tone="muted">{m.mulai}</Badge>
                                    ) : sisa ? (
                                        <small className="num">{m.sisa(sisa)}</small>
                                    ) : (
                                        <Badge tone="warn">{m.penuh}</Badge>
                                    )}
                                </span>
                                <span>
                                    {r.reason}
                                    <small className="num">{saat(r.createdAt, lang)}</small>
                                </span>
                                <span className="acts">
                                    <button
                                        type="button"
                                        className="btn btn--small"
                                        disabled={sibuk}
                                        onClick={() => setTolak(r)}
                                    >
                                        {m.tolak}
                                    </button>
                                    {!mulai && (
                                        <button
                                            type="button"
                                            className="btn btn--small btn--primary"
                                            disabled={sibuk}
                                            onClick={() => void setujui(r, !sisa)}
                                        >
                                            {sisa ? m.setuju : m.setujuLebih}
                                        </button>
                                    )}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <StateView kind="empty" title={m.kosong} body={m.kosongIsi} />
            )}
            <Pager pg={pg} noun={NOUN[lang].baris} lang={lang} />
            {putus.length > 0 && (
                <details className="pan-lipat">
                    <summary>{m.putus(putus.length)}</summary>
                    <ul className="pan-baris">
                        {putus.map((r) => (
                            <li key={r.id}>
                                <span>
                                    <b>{r.nama}</b>
                                    <small>
                                        {ruang(r.fromSlot)?.room ?? "-"} → {ruang(r.toSlot)?.room ?? "-"}
                                        {r.note && ` · ${r.note}`}
                                    </small>
                                </span>
                                {r.decidedBy && <span className="chip-a">{r.decidedBy}</span>}
                                <Badge tone={r.status === "approved" ? "ok" : "muted"}>
                                    {m.st[r.status as keyof typeof m.st]}
                                </Badge>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
            {tolak && (
                <Tolak
                    lang={lang}
                    r={tolak}
                    ruang={ruang(tolak.fromSlot)?.room ?? "-"}
                    onClose={() => setTolak(null)}
                    kirim={async (note) => {
                        const salah = await kirim(tolak, { approve: false, note });
                        if (salah && !didahului(salah)) return false;
                        bilang(salah ? m.didahului : m.ditolak, salah ? "warn" : "ok");
                        return true;
                    }}
                />
            )}
        </section>
    );
}

function Tolak({
    lang,
    r,
    ruang,
    kirim,
    onClose,
}: {
    lang: TabProps["lang"];
    r: BoardRequest;
    ruang: string;
    kirim(note?: string): Promise<boolean>;
    onClose(): void;
}) {
    const m = PL[lang].minta;
    const [catatan, setCatatan] = useState("");
    return (
        <SetelanDialog
            lang={lang}
            title={m.tanya(r.nama)}
            sub={m.tanyaIsi(ruang)}
            selalu
            kotor={!!catatan.trim()}
            simpan={m.tolakBtn}
            kirim={() => kirim(catatan.trim() || undefined)}
            onClose={onClose}
        >
            <div className="flex flex-wrap gap-2">
                {m.alasan.map((x) => (
                    <button
                        type="button"
                        className="chipbtn"
                        key={x}
                        aria-pressed={catatan === x}
                        onClick={() => setCatatan(x)}
                    >
                        {x}
                    </button>
                ))}
            </div>
            <Field label={m.catatan}>
                <textarea rows={3} maxLength={200} value={catatan} onChange={(e) => setCatatan(e.target.value)} />
            </Field>
        </SetelanDialog>
    );
}
