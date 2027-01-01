/** Cari Pengganti: ask one free asisten to cover a group whose asisten is on leave, or tell everyone who is free. */
import { useState } from "react";
import { MegaphoneIcon } from "@phosphor-icons/react";
import { postJson } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { orangTanggal, type MingguSlot } from "../../../lib/penugasan-minggu";
import Dialog from "../../v2/Dialog";
import { J, pesanJ } from "../strings";
import type { OrangJadwal } from "../types";
import { namaGrup } from "./Kode";
import { Paged } from "../../ui/Pager";

export default function CariPengganti({
    lang,
    jadwalId,
    m,
    nomor,
    izin,
    orang,
    slot,
    onClose,
    onUbah,
}: {
    lang: Lang;
    jadwalId: number;
    m: MingguSlot;
    nomor: number;
    /** Who is on leave. */ izin: string;
    orang: OrangJadwal[];
    /** "Senin · Slot 2 · 09:30" */ slot: string;
    onClose: () => void;
    onUbah: () => void;
}) {
    const t = J[lang];
    const [busy, setBusy] = useState(false);
    const sibuk = orangTanggal(m.kursi, m.tugas);
    for (const x of m.izin) if (x.status !== "dibatalkan") sibuk.add(x.kode.toUpperCase());
    const diminta = new Set(m.tugas.filter((x) => x.status === "diminta").map((x) => x.nim));
    const bebas = orang.filter((o) => o.status === "aktif" && !sibuk.has(o.kode.toUpperCase()));

    async function kirim(isi: object, pesan: string, selesai?: () => void) {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/penugasan", {
            jadwalId,
            ...isi,
        }).catch((e: { kode?: string }) => ({ ok: false, kode: e.kode }));
        setBusy(false);
        if (!r.ok) return window.Toast?.show(pesanJ(t, r.kode), "danger");
        window.Toast?.show(pesan, "ok");
        onUbah();
        selesai?.();
    }
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.coverTitle(namaGrup(nomor, lang))}
            sub={t.coverDesc(slot, izin)}
            lang={lang}
            actions={
                <>
                    <button
                        type="button"
                        className="btn dlg__left"
                        disabled={busy}
                        onClick={() =>
                            void kirim(
                                {
                                    aksi: "umumkan",
                                    nim: orang.find((o) => o.kode.toUpperCase() === izin)?.nim ?? "",
                                },
                                t.toldAll,
                                onClose,
                            )
                        }
                    >
                        <MegaphoneIcon aria-hidden="true" />
                        {t.tellAll}
                    </button>
                    <button type="button" className="btn btn--primary" onClick={onClose}>
                        {t.close}
                    </button>
                </>
            }
        >
            {bebas.length ? (
                <Paged items={bebas} id="jadwal-pengganti" size={10} lang={lang}>
                    {(hal) => (
                        <ul className="cari">
                            {hal.map((o) => (
                                <li key={o.nim}>
                                    <b className="chip-a">{o.kode.toUpperCase()}</b>
                                    <span>{o.nama}</span>
                                    {diminta.has(o.nim) ? (
                                        <span className="badge badge--ok">{t.asked}</span>
                                    ) : (
                                        <button
                                            type="button"
                                            className="btn btn--small"
                                            disabled={busy}
                                            onClick={() =>
                                                void kirim(
                                                    { aksi: "minta", kelompok: nomor, nim: o.nim },
                                                    t.askedToast(`${o.nama} (${o.kode.toUpperCase()})`),
                                                )
                                            }
                                        >
                                            {t.ask}
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </Paged>
            ) : (
                <p className="small">{t.coverNone}</p>
            )}
            <p className="small">{t.coverHint}</p>
        </Dialog>
    );
}
