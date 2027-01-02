/**
 * One written report (?dok=N): my own draft opens in the editor (dokumen/Tulis.tsx), anything sent opens for reading and
 * comments (dokumen/Baca.tsx).
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CaretLeftIcon } from "@phosphor-icons/react";
import { useSiaran } from "../../lib/live/broadcast";
import StateView from "../ui/StateView";
import Baca from "./dokumen/Baca";
import { muatLaporan, type Komentar, type Laporan } from "./dokumen/daftar";
import { DS } from "./dokumen/strings";
import Tulis, { kunciDraf, type Isi } from "./dokumen/Tulis";
import type { Riwayat } from "./data";
import type { Ctx } from "./home/umum";
import { sisaTulisan } from "./useSimpanan";

export default function Builder({
    id,
    riwayat,
    c,
    admin,
    onBack,
    onOpen,
}: {
    id: number;
    riwayat: Riwayat;
    c: Ctx;
    admin: boolean;
    onBack(): void;
    onOpen(id: number): void;
}) {
    const s = DS[c.lang];
    const [data, setData] = useState<{ laporan: Laporan; komentar: Komentar[] } | null>(null);
    const [gagal, setGagal] = useState<"hilang" | "muat" | null>(null);
    // The open editor says whether everything typed is stored; until then nothing from the server takes its place.
    const bersih = useRef(() => true);
    const load = useCallback(async () => {
        try {
            const d = await muatLaporan(id);
            if (!bersih.current()) return;
            const sisa = sisaTulisan<Isi>(kunciDraf(c.me, id));
            setGagal(d.ok || sisa ? null : "hilang");
            if (d.ok) setData(d);
            // Deleted elsewhere while text of mine waits: the editor opens on it, and saving finds out and asks.
            else if (sisa)
                setData({
                    laporan: {
                        id,
                        ...sisa.isi,
                        status: "draf",
                        penulisNim: c.me,
                        balasan: null,
                        diprosesOleh: null,
                        diubahPada: sisa.dasar ?? "",
                        dikirimPada: null,
                    },
                    komentar: [],
                });
        } catch {
            setGagal("muat");
        }
    }, [id, c.me]);
    useEffect(() => {
        void load();
    }, [load]);
    // A comment, a review or another tab's save.
    useSiaran(["laporan"], () => void load(), true, 1_000);

    const kembali = (
        <button type="button" className="back10 small" onClick={onBack}>
            <CaretLeftIcon aria-hidden="true" />
            {c.t.allDocs}
        </button>
    );
    let isi: ReactNode;
    if (gagal === "hilang") isi = <StateView kind="empty" title={s.gone} body={s.goneBody} />;
    else if (!data)
        isi = gagal ? (
            <StateView
                kind="error"
                title={s.loadFail}
                action={
                    <button type="button" className="btn" onClick={() => void load()}>
                        {s.retry}
                    </button>
                }
            />
        ) : (
            <StateView kind="loading" title={s.loading} />
        );
    // Sent elsewhere while text of mine waits: the editor first, where I choose what becomes of it.
    else if (data.laporan.status === "draf" || sisaTulisan(kunciDraf(c.me, id)))
        isi = (
            <Tulis
                doc={data.laporan}
                riwayat={riwayat}
                c={c}
                bersih={bersih}
                onMuat={load}
                onBack={onBack}
                onOpen={onOpen}
            />
        );
    else
        isi = (
            <Baca
                doc={data.laporan}
                komentar={data.komentar}
                rows={riwayat.rows ?? []}
                c={c}
                admin={admin}
                onMuat={load}
            />
        );
    return (
        <>
            {kembali}
            {isi}
        </>
    );
}
