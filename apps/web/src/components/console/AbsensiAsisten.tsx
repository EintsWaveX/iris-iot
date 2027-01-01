/**
 * Absensi Asisten (mockup 04 d-asisten): the band's button (a dot per expected Asisten, lit once they came, and
 * "n/m") and its side sheet: the counts, the slot's clock as zones, one row per Asisten with the PJ's Tandai Hadir and
 * Ubah, the volunteers' offers, the take-overs to judge, and the PJ with Geser Jam Sesi. Renders inside the band's
 * `.v2`; the data is Console's useHadirSlot.
 */
import { useState } from "react";
import { ClockIcon, UserCheckIcon } from "@phosphor-icons/react";
import Dialog from "../ui/Dialog";
import HadirTrack, { bayarBaris, labelStatus, type HadirSlot } from "./HadirTrack";
import { GeserJam, UbahStatus } from "./HadirDialogs";
import { jamMenit } from "../../lib/app";
import type { StatusLive } from "../../lib/hadir-mengajar";
import type { Lang } from "../../lib/kelas";
import type { Strings } from "./strings";
import type { HadirSlotState, Mengajar } from "./useHadirSlot";
import { BAND } from "./bandStrings";
import { Paged } from "../ui/Pager";

const BADGE: Partial<Record<StatusLive, string>> = {
    tepat: "ok",
    telat: "warn",
    berjalan: "warn",
    mm: "danger",
    mangkir: "danger",
    lewat: "danger",
};

/** The Asisten the slot expects today, Izin left out: the button's dots. */
const diharap = (hd: HadirSlot) => hd.baris.filter((x) => x.diharapkan && x.status !== "izin");

export function AbsensiTombol({ hd, lang, onClick }: { hd: HadirSlot; lang: Lang; onClick: () => void }) {
    const xs = diharap(hd);
    const n = xs.filter((x) => x.hadirPada).length;
    const telat = xs.some((x) => x.status === "lewat" || x.status === "mangkir");
    return (
        <button type="button" className="btn att" onClick={onClick} aria-label={BAND[lang].attAria(n, xs.length)}>
            <UserCheckIcon aria-hidden="true" />
            {BAND[lang].absTitle}
            <span className="att__dots" aria-hidden="true">
                {xs.map((x) => (
                    <i key={x.nim} className={x.hadirPada ? "on" : undefined} />
                ))}
            </span>
            <b className={`mono${telat ? " att__no" : ""}`}>
                {n}/{xs.length}
            </b>
        </button>
    );
}

export default function AbsensiAsisten({
    t,
    lang,
    open,
    onClose,
    slot,
    sesiSlot,
    meNim,
    hakHadir,
}: {
    t: Strings;
    lang: Lang;
    open: boolean;
    onClose: () => void;
    slot: HadirSlotState;
    /** The slot number of today's session, for the sub line. */
    sesiSlot: number | null;
    meNim: string;
    /** The hadir right: may change their own status when PJ. */
    hakHadir: boolean;
}) {
    const [geser, setGeser] = useState(false);
    const [ubahRow, setUbahRow] = useState<string | null>(null);
    const { data, kirim, pj, jawab } = slot;
    const hd = data?.hadir ?? null;
    if (!data || !hd) return null;
    const l = t.lp;
    const h = l.hd;
    const b = BAND[lang];
    const baris = new Map(hd.baris.map((x) => [x.nim, x]));
    const tawar = data.mengajar.filter((m) => m.jenis === "sukarela" && m.status === "diminta");
    const rows = data.mengajar.filter((m) => !tawar.includes(m));
    const kode = (nim: string) => data.mengajar.find((m) => m.nim === nim)?.kode ?? nim;
    const pjNama = data.mengajar.find((m) => m.kode === hd.pj)?.nama;
    const xs = diharap(hd);
    const jumlah: [string, number, string][] = [
        ["ok", xs.filter((x) => x.status === "tepat").length, b.asTepat],
        ["warn", xs.filter((x) => x.status === "telat" || x.status === "mm").length, b.asTelat],
        ["danger", xs.filter((x) => !x.hadirPada).length, b.asBelum],
    ];
    if (tawar.length) jumlah.push(["", tawar.length, b.asTawar]);
    const jamNormal = hd.geser?.dari ?? jamMenit(hd.base);

    const baris1 = (m: Mengajar) => {
        const x = baris.get(m.nim);
        // A judged row's own check-in: the time and Tandai Hadir follow its status.
        const hadirPada = x ? x.hadirPada : m.hadirPada;
        const izin = m.jenis === "izin" || x?.status === "izin";
        const st = x?.status;
        const tone = izin ? undefined : !hadirPada || st === "mm" ? "no" : st === "telat" ? "warn" : "ok";
        const bayar = x ? bayarBaris(h, x, hd.potongan).tx : "";
        return (
            <li key={m.nim} data-tone={tone}>
                <span className="av">{m.kode}</span>
                <span className="who__b">
                    <b>
                        {m.nama}
                        {m.nim === meNim ? b.kamu : ""}
                    </b>
                    <span>
                        {m.jenis === "izin"
                            ? l.izin(m.alasan ?? null)
                            : m.pegang.length
                              ? l.holds(m.pegang)
                              : l.noGroup}
                    </span>
                    {x?.ubah?.alasan && <span>{h.changedBy(x.ubah.alasan)}</span>}
                </span>
                {hadirPada ? (
                    <span className="arr mono">{jamMenit(hadirPada)}</span>
                ) : izin ? (
                    <span />
                ) : (
                    <span className="arr font-body text-[0.88rem] text-muted">{b.belumDatang}</span>
                )}
                {x && st !== "lepas" ? (
                    <>
                        <span className={`badge badge--${(st && BADGE[st]) ?? "muted"}`}>
                            {labelStatus(h, x.status, x.menit)}
                        </span>
                        {bayar && <span className="small pay">{bayar}</span>}
                    </>
                ) : (
                    <span />
                )}
                <span className="acts">
                    {hd.bolehPj && !hadirPada && m.jenis !== "izin" && (
                        <button
                            type="button"
                            className="btn btn--small"
                            onClick={() => void kirim({ aksi: "asisten", nim: m.nim }, l.marked(m.nama))}
                        >
                            {l.mark}
                        </button>
                    )}
                    {hd.bolehPj && x && st !== "lepas" && (m.nim !== meNim || hakHadir) && (
                        <button type="button" className="btn btn--small" onClick={() => setUbahRow(m.nim)}>
                            {h.ubah}
                        </button>
                    )}
                </span>
            </li>
        );
    };

    return (
        <>
            <Dialog open={open} onClose={onClose} size="side" title={b.absTitle} sub={b.absSub(sesiSlot)} lang={lang}>
                <div className="asum">
                    {jumlah.map(([tone, n, label]) => (
                        <span key={label} data-tone={tone || undefined}>
                            <span className="n">{n}</span>
                            {label}
                        </span>
                    ))}
                </div>
                <HadirTrack h={h} hadir={hd} />
                <ul className="asis">{rows.map(baris1)}</ul>
                {hd.ambilAlih.map((a) => (
                    <div key={`${a.nim}:${a.kelompok ?? ""}`} className="note note--warn">
                        <b>{h.aaTitle(kode(a.nim), a.kelompok, kode(a.oleh))}</b> {h.aaBody(kode(a.nim))}
                        <span className="acts">
                            {hd.bolehPj ? (
                                <>
                                    <button
                                        type="button"
                                        className="btn btn--small"
                                        onClick={() =>
                                            void pj({ aksi: "aa", nim: a.nim, izin: false }, h.aaKept(kode(a.nim)))
                                        }
                                    >
                                        {h.aaKeep}
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn--small btn--primary"
                                        onClick={() =>
                                            void pj({ aksi: "aa", nim: a.nim, izin: true }, h.aaMarked(kode(a.nim)))
                                        }
                                    >
                                        {h.aaIzin}
                                    </button>
                                </>
                            ) : (
                                <span className="small">{h.aaWait}</span>
                            )}
                        </span>
                    </div>
                ))}
                {tawar.length > 0 && (
                    <>
                        <h3 className="h3">{b.tawarH}</h3>
                        <Paged items={tawar} id="absensi-tawar" size={10} lang={lang}>
                            {(hal) => (
                                <ul className="asis">
                                    {hal.map((m) => (
                                        <li key={m.nim} className="border-accent" data-tone="info">
                                            <span className="av">{m.kode}</span>
                                            <span className="who__b">
                                                <b>{m.nama}</b>
                                                <span>{l.offer}</span>
                                            </span>
                                            <span />
                                            <span />
                                            <span className="acts">
                                                <button
                                                    type="button"
                                                    className="btn btn--small btn--danger"
                                                    onClick={() => void jawab(m, false)}
                                                >
                                                    {l.decline}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn--small btn--primary"
                                                    onClick={() => void jawab(m, true)}
                                                >
                                                    {l.accept}
                                                </button>
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Paged>
                    </>
                )}
                <div className="acts asis__foot">
                    <span className="small">{hd.pj ? b.pjLine(pjNama ?? hd.pj, hd.pj) : ""}</span>
                    {hd.bolehPj && (
                        <button type="button" className="btn btn--small" onClick={() => setGeser(true)}>
                            <ClockIcon aria-hidden="true" />
                            {hd.geser ? h.geserUbah : h.geser}
                        </button>
                    )}
                </div>
            </Dialog>
            <GeserJam
                t={t}
                lang={lang}
                open={geser}
                onOpenChange={setGeser}
                normal={jamNormal}
                sekarang={jamMenit(hd.base)}
                alasanAwal={hd.geser?.alasan ?? ""}
                onSave={(jam, alasan) =>
                    pj({ aksi: "geser", jam, alasan }, jam ? h.gDone(jam) : h.gBackDone(jamNormal))
                }
            />
            <UbahStatus
                t={t}
                lang={lang}
                row={ubahRow ? (baris.get(ubahRow) ?? null) : null}
                base={hd.base}
                potongan={hd.potongan}
                sesiLabel={sesiSlot ? h.uSesi(sesiSlot) : ""}
                onOpenChange={(o) => !o && setUbahRow(null)}
                onSave={(body) => pj({ aksi: "status", nim: ubahRow, ...body }, h.uDone(kode(ubahRow ?? "")))}
            />
        </>
    );
}
