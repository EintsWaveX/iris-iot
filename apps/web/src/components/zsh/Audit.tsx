import { useCallback, useState } from "react";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import Badge from "../ui/Badge";
import Memuat from "./Memuat";
import { dariPg, useBerkala, usePanel, waktu, type BarisAudit } from "./zsh";
import Pager, { useMuatHabis, usePager } from "../ui/Pager";

const AREA = { masuk: "Masuk", db: "Basis Data", akun: "Akun", sistem: "Sistem" } as const;

/** The audit rows, newest first, each with Urungkan while it can still be taken back. */
export default function Audit({
    banyak,
    lanjut,
}: {
    banyak: number;
    /** Older rows too, as the pages reach them. */ lanjut?: boolean;
}) {
    const { z, kabar } = usePanel();
    const [baris, setBaris] = useState<BarisAudit[] | null>(null);
    const [lebih, setLebih] = useState(false);
    const [sibuk, setSibuk] = useState<string | null>(null);

    const muat = useCallback(
        async (sebelum?: string) => {
            const r = await z<{ audit: BarisAudit[]; lebih: boolean }>("audit", {
                banyak,
                sebelum,
                diam: true,
            });
            if (!r.ok) return;
            setBaris((b) => (sebelum ? [...(b ?? []), ...r.audit] : r.audit));
            setLebih(r.lebih);
        },
        [z, banyak],
    );
    useBerkala(() => void muat(), null);

    async function urungkan(id: string) {
        setSibuk(id);
        const r = await z("urung", { id: Number(id) });
        setSibuk(null);
        if (r.ok) kabar("Diurungkan. Nilai sebelumnya dipulihkan.");
        void muat();
    }

    const pg = usePager(baris ?? [], { id: "zsh-audit", size: 20 });
    useMuatHabis(pg, !!lanjut && lebih, () => void muat(baris!.at(-1)!.id));

    if (!baris) return <Memuat lagi={() => void muat()} />;
    if (!baris.length) return <p className="small">Belum ada catatan.</p>;
    return (
        <>
            <ul className="zsh__list">
                {pg.rows.map((b) => (
                    <li key={b.id}>
                        <span className="mono small">{waktu(dariPg(b.pada))}</span>
                        <Badge tone="muted">{AREA[b.area]}</Badge>
                        <span className="small flex-1 min-w-0" title={b.ip ? `Dari ${b.ip}` : undefined}>
                            {b.sasaran && !b.isi.includes(b.sasaran) ? `${b.sasaran} · ` : ""}
                            {b.isi}
                        </span>
                        {b.bisa === "t" && (
                            <button
                                type="button"
                                className="btn btn--small"
                                disabled={sibuk !== null}
                                aria-busy={sibuk === b.id || undefined}
                                onClick={() => void urungkan(b.id)}
                            >
                                <ArrowCounterClockwiseIcon aria-hidden="true" />
                                Urungkan
                            </button>
                        )}
                    </li>
                ))}
            </ul>
            <Pager pg={pg} lagi={!!lanjut && lebih} />
        </>
    );
}
