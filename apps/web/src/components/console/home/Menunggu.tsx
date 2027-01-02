/** What waits for me: robot jobs that stopped, help between assistants, and my sessions with something unfinished. */
import { useState } from "react";
import {
    CheckCircleIcon,
    ClipboardTextIcon,
    ClockCounterClockwiseIcon,
    CloudArrowUpIcon,
    PaperPlaneTiltIcon,
    PencilSimpleIcon,
} from "@phosphor-icons/react";
import { postJson, tanggalPanjang } from "../../../lib/app";
import type { Lang } from "../../../lib/language";
import { tunggu, type Beranda, type Tunggu } from "../../../lib/console/home";
import { sebutKelompok } from "../../../lib/console/after-session";
import { modulLabel } from "../../../lib/labels";
import { kunciTunggu } from "../../../lib/ignored";
import { AbaiCtx, AbaikanSemua, LihatDiabaikan, useAbaikan } from "../../ui/Abaikan";
import Pager, { usePager } from "../../ui/Pager";
import HelpRows, { kunciBantuan, useBantuan } from "../HelpCard";
import RobotRows, { useRobotSaya } from "../seelabs/RobotInbox";
import Baris from "./Baris";
import { HV } from "./homeV2Strings";

const IKON = {
    kirim: PaperPlaneTiltIcon,
    nilai: PencilSimpleIcon,
    simpan: CloudArrowUpIcon,
    pj: ClipboardTextIcon,
    lupa: ClockCounterClockwiseIcon,
};

export default function Menunggu({
    b,
    lang,
    nama,
    onChanged,
    onTable,
    onSeelabsSesi,
}: {
    b: Beranda;
    lang: Lang;
    nama: (nim: string | null) => string;
    onChanged: () => void;
    onTable: (sesiId: number) => void;
    onSeelabsSesi: (sesiId: number) => void;
}) {
    const v = HV[lang];
    const bantuan = useBantuan();
    const robot = useRobotSaya();
    const [kirim, setKirim] = useState<number | null>(null);
    const abai = useAbaikan(lang);
    const [lihat, setLihat] = useState(false);
    const { hariIni, lalu } = tunggu(b);
    const { wajib, bebas } = kunciBantuan(bantuan.data);
    const sesiku = [...hariIni, ...lalu].map(kunciTunggu);
    const diabaikan = [...robot.kunci, ...bebas, ...sesiku].filter(abai.punya);
    // As drawn below: robot, help, today, earlier.
    const menunggu = [...robot.kunci, ...wajib, ...bebas, ...sesiku].filter((k) => !abai.punya(k));
    const bisa = menunggu.filter((k) => !wajib.includes(k));
    const n = menunggu.length;
    const buka = lihat && diabaikan.length > 0;
    const pg = usePager(buka ? diabaikan : menunggu, { id: "menunggu", size: 5, reset: [buka] });
    const tampil = new Set(pg.rows);
    const gagal = (robot.poll.errors > 0 && !robot.poll.data) || (bantuan.errors > 0 && !bantuan.data);
    const muat = (!robot.poll.data || !bantuan.data || !abai.siap) && !gagal;

    async function kirimNilai(x: Extract<Tunggu, { k: "kirim" }>) {
        setKirim(x.sesiId);
        const ok: number[] = [];
        for (const g of x.grup) {
            const r = await postJson<{ ok: boolean }>("/api/session/nilai", {
                sesiId: x.sesiId,
                kelompokId: g.id,
                kirim: true,
            }).catch(() => ({ ok: false }));
            if (r.ok) ok.push(g.nomor);
        }
        setKirim(null);
        if (ok.length) window.Toast?.show(v.sentOk(sebutKelompok(ok, lang)), "ok");
        if (ok.length < x.grup.length)
            window.Toast?.show(v.sentSome, "warn", {
                action: { label: v.table, onClick: () => onTable(x.sesiId) },
            });
        onChanged();
    }

    const baris = (x: Tunggu) => {
        const g = sebutKelompok(x.nomor, lang);
        const kapan = v.when(
            modulLabel(x.modul, lang),
            x.tanggal === b.tanggal ? v.todayWord : tanggalPanjang(x.tanggal, lang),
            x.slot,
        );
        const tabel = (
            <button type="button" className="btn btn--small" onClick={() => onTable(x.sesiId)}>
                {x.k === "nilai" ? v.act.isi : v.table}
            </button>
        );
        const seelabs = (
            <button type="button" className="btn btn--small" onClick={() => onSeelabsSesi(x.sesiId)}>
                {x.k === "simpan" ? v.act.akun : v.act.token}
            </button>
        );
        const [judul, sub, tombol] =
            x.k === "kirim"
                ? [
                      v.row.kirim(g),
                      "",
                      <>
                          <button
                              type="button"
                              className="btn btn--small btn--primary"
                              disabled={kirim !== null}
                              aria-busy={kirim === x.sesiId || undefined}
                              onClick={() => void kirimNilai(x)}
                          >
                              {v.act.kirim}
                          </button>
                          {tabel}
                      </>,
                  ]
                : x.k === "nilai"
                  ? [v.row.nilai(g), v.rowSub.sisa(x.kosong), tabel]
                  : x.k === "simpan"
                    ? [
                          v.row.simpan(g),
                          [x.tanggal === b.tanggal && v.rowSub.batas, x.antre && v.rowSub.antre]
                              .filter(Boolean)
                              .join(" "),
                          x.akun ? seelabs : tabel,
                      ]
                    : x.k === "pj"
                      ? [v.row.pj(g, x.pemegang.join(", ")), v.rowSub.pj, tabel]
                      : [
                            v.row.lupa(g),
                            x.kurang.map((k) => v.rowSub[k]).join(" "),
                            x.kurang.includes("kirim") ? tabel : seelabs,
                        ];
        return (
            <Baris
                key={`${x.k}${x.sesiId}`}
                kunci={kunciTunggu(x)}
                Icon={IKON[x.k]}
                judul={judul}
                sub={`${kapan}${sub ? `. ${sub}` : ""}`}
            >
                {tombol}
            </Baris>
        );
    };

    return (
        <section className="card kwait" aria-labelledby="h-tunggu" aria-busy={muat || undefined}>
            <div className="todo__head">
                <h2 id="h-tunggu">{v.wait}</h2>
                {n > 0 && <span className="tag tag--warn">{n}</span>}
            </div>
            {gagal && (
                <p className="kwait__fail">
                    {v.waitFail}{" "}
                    <button type="button" className="linkbtn" onClick={() => (robot.poll.refresh(), bantuan.refresh())}>
                        {v.retry}
                    </button>
                </p>
            )}
            {pg.total > 0 && !muat ? (
                <>
                    <ul className="tasks">
                        <AbaiCtx value={{ abai, tampil }}>
                            <RobotRows
                                lang={lang}
                                robot={robot}
                                dari={(id) => b.kelompokDari?.[id] ?? 0}
                                onTable={onTable}
                            />
                            <HelpRows lang={lang} nama={nama} poll={bantuan} onChanged={onChanged} />
                            {hariIni.map(baris)}
                            {lalu.some((x) => tampil.has(kunciTunggu(x))) && <li className="todo__sec">{v.before}</li>}
                            {lalu.map(baris)}
                        </AbaiCtx>
                    </ul>
                    <Pager pg={pg} lang={lang} />
                </>
            ) : (
                !gagal &&
                (muat ? (
                    <span
                        className="block h-40 rounded-ctl bg-surface-2 motion-safe:animate-pulse"
                        aria-hidden="true"
                    />
                ) : (
                    <p className="todo__none">
                        <CheckCircleIcon weight="fill" aria-hidden="true" />
                        {v.waitNone}
                    </p>
                ))
            )}
            {!muat && (diabaikan.length > 0 || bisa.length > 1) && (
                <footer className="flex flex-wrap gap-1 px-3 pt-2 border-t border-hairline-faint">
                    {!buka && <AbaikanSemua abai={abai} kunci={bisa} />}
                    <LihatDiabaikan abai={abai} n={diabaikan.length} buka={buka} setBuka={setLihat} />
                </footer>
            )}
        </section>
    );
}
