/** Home's inbox rows for the SeeLabs robot (Phase 14, mockup s14-home): my
 *  jobs that stopped and that nothing newer replaced, each with its way on:
 *  the Account page for a refused password or a changed PC key, the score
 *  table for a Token Khusus, Coba Lagi for the rest. Since 2026-10-17 also
 *  what the read-back flagged: my groups that differ in SeeLabs (to the score
 *  table) and Rekap BAP days that don't match Bayar (flags only). Nothing
 *  when all is well. */
import { useState } from "react";
import { RobotIcon } from "@phosphor-icons/react";
import { getJson, href, postJson, tanggalPanjang } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import { jamServer } from "../../../lib/jam";
import type { Lang } from "../../../lib/kelas";
import { kelompokLabel } from "../../../lib/labels";
import { kunciBaca, kunciBap, kunciRobot } from "../../../lib/abaikan";
import type { StatusBaca } from "../../../lib/seelabs-baca";
import { PRAKTIKUM_SEELABS } from "../../../lib/seelabs-robot";
import Baris from "../home/Baris";
import { BC } from "./bacaStrings";
import { RB } from "./robotStrings";

interface Tugas {
    id: number;
    jenis: string;
    sesiId: number | null;
    kelompok: number | null;
    klp: string | null;
    status: string;
    galat: string | null;
    rinci?: string | null;
    dibuat: string;
}

interface Bacaku {
    beda: {
        sesiId: number;
        kelompokNomor: number;
        modul: number;
        tanggal: string;
        status: StatusBaca;
    }[];
    bap: { id: number; tanggal: string; shift: number; jenis: "hanya_iris" | "hanya_seelabs" }[];
}

const SEPEKAN_MS = 7 * 86_400_000;

/** Failed jobs from the last week with no newer job for the same thing. */
function tugasMacet(tugas: Tugas[], sekarang = Date.now()): Tugas[] {
    const kunci = (t: Tugas) => `${t.jenis}|${t.sesiId ?? 0}|${t.kelompok ?? 0}|${t.klp ?? ""}`;
    const terbaru = new Map<string, Tugas>();
    for (const t of [...tugas].sort((a, b) => b.id - a.id)) if (!terbaru.has(kunci(t))) terbaru.set(kunci(t), t);
    return [...terbaru.values()].filter(
        (t) => t.status === "gagal" && t.jenis !== "uji" && sekarang - new Date(t.dibuat).getTime() < SEPEKAN_MS,
    );
}

/** My stopped jobs and what the read-back flagged, with the key of each row. */
export function useRobotSaya() {
    const poll = usePoll(
        () => getJson<{ ok: boolean; tugas: Tugas[]; bacaku?: Bacaku }>("/api/session/robot"),
        120_000,
        true,
        ["seelabs"],
    );
    const d = poll.data?.ok ? poll.data : null;
    const macet = d ? tugasMacet(d.tugas, jamServer()) : [];
    const beda = d?.bacaku?.beda ?? [];
    const bap = d?.bacaku?.bap ?? [];
    return {
        poll,
        macet,
        beda,
        bap,
        kunci: [
            ...macet.map((j) => kunciRobot(j.id)),
            ...beda.map((g) => kunciBaca(g.sesiId, g.kelompokNomor, g.status)),
            ...bap.map((f) => kunciBap(f.id)),
        ],
    };
}

export default function RobotRows({
    lang,
    robot,
    dari,
    onTable,
}: {
    lang: Lang;
    robot: ReturnType<typeof useRobotSaya>;
    /** A session's own group offset (src/lib/sesi-paralel.ts). */ dari: (sesiId: number) => number;
    onTable: (sesiId: number) => void;
}) {
    const t = RB[lang];
    const b = BC[lang];
    const [busy, setBusy] = useState<number | null>(null);

    async function ulang(id: number) {
        setBusy(id);
        const r = await postJson<{ ok: boolean }>("/api/session/robot", {
            aksi: "ulang",
            tugasId: id,
        }).catch(() => ({ ok: false }));
        setBusy(null);
        window.Toast?.show(r.ok ? t.queued : t.failed, r.ok ? "ok" : "danger");
        robot.poll.refresh();
    }

    return (
        <>
            {robot.macet.map((j) => {
                const akun = j.galat === "ditolak" || j.galat === "segel_rusak";
                const token = j.galat === "butuh_token" || j.galat === "token_salah";
                const kelas =
                    j.klp && j.jenis === "jaga"
                        ? j.klp === String(PRAKTIKUM_SEELABS.internasional)
                            ? t.kelas.internasional
                            : t.kelas.reguler
                        : null;
                const judul = [
                    t.kind[j.jenis] ?? j.jenis,
                    j.kelompok && kelompokLabel(j.kelompok - dari(j.sesiId ?? 0), lang),
                    j.klp && j.jenis === "nilai" && `KLP ${j.klp}`,
                    kelas,
                ]
                    .filter(Boolean)
                    .join(" · ");
                return (
                    <Baris
                        key={j.id}
                        kunci={kunciRobot(j.id)}
                        Icon={RobotIcon}
                        judul={judul}
                        sub={`${t.err[j.galat ?? "bentuk_berubah"] ?? t.failed}${j.galat === "seelabs_menolak" && j.rinci ? ` "${j.rinci}"` : ""}`}
                    >
                        {akun ? (
                            <a className="btn btn--small" href={href(lang, "/account?tab=seelabs")}>
                                {t.enterAgain}
                            </a>
                        ) : token && j.sesiId !== null ? (
                            <button type="button" className="btn btn--small" onClick={() => onTable(j.sesiId!)}>
                                {t.tokenSend}
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="btn btn--small"
                                disabled={busy !== null}
                                aria-busy={busy === j.id || undefined}
                                onClick={() => void ulang(j.id)}
                            >
                                {t.tryAgain}
                            </button>
                        )}
                    </Baris>
                );
            })}
            {robot.beda.map((g) => (
                <Baris
                    key={`baca-${g.sesiId}-${g.kelompokNomor}`}
                    kunci={kunciBaca(g.sesiId, g.kelompokNomor, g.status)}
                    Icon={RobotIcon}
                    judul={(g.status === "hilang"
                        ? b.inboxHilang
                        : g.status === "hanya_seelabs"
                          ? b.inboxHanya
                          : b.inbox)(g.kelompokNomor - dari(g.sesiId))}
                    sub={`${b.kolModul} ${g.modul} · ${tanggalPanjang(g.tanggal, lang)}`}
                >
                    <button type="button" className="btn btn--small" onClick={() => onTable(g.sesiId)}>
                        {b.buka}
                    </button>
                </Baris>
            ))}
            {robot.bap.map((f) => (
                <Baris
                    key={`bap-${f.id}`}
                    kunci={kunciBap(f.id)}
                    Icon={RobotIcon}
                    judul={(f.jenis === "hanya_iris" ? b.bapIris : b.bapSeelabs)(
                        tanggalPanjang(f.tanggal, lang),
                        f.shift,
                    )}
                />
            ))}
        </>
    );
}
