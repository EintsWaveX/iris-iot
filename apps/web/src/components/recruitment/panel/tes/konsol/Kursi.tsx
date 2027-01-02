/** The seats of the room. What is not normal stands out; one row of filters, each with how many it would show. */
import { useState } from "react";
import { NotePencilIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import {
    FILTERS,
    attentionReasons,
    countFilters,
    matchFilter,
    summarize,
    type Filter,
} from "../../../../../lib/recruitment/exam/incidents";
import { bekerja } from "../../../../../lib/recruitment/exam/console";
import { roomView, seatLeft } from "../../../../../lib/recruitment/exam/room";
import type { ConsoleSeat, ConsoleView } from "../../../../../lib/recruitment/exam/room-api";
import type { LiveStatus } from "../../../../../lib/live/socket";
import type { Hadir, Kemajuan } from "../../../../../lib/recruitment/exam/room-client";
import Badge from "../../../../ui/Badge";
import { RG } from "../ruang/ruangStrings";
import { MENIT, keTile, lama, terhubung } from "./bantu";
import { KO } from "./konsolStrings";

interface P {
    lang: Lang;
    v: ConsoleView;
    now: number;
    hadir: Hadir | null;
    live: LiveStatus;
    kemajuan: Kemajuan;
    pilih: number | null;
    onPilih(candidateId: number): void;
}

/** A seat's state in words. */
function status(lang: Lang, v: ConsoleView, s: ConsoleSeat, online: boolean | null, now: number): string {
    const g = RG[lang].con.grid.status,
        k = KO[lang].kursi,
        { view } = roomView(v.state, now);
    if (view === "finished") return s.checkedIn ? k.ikut : k.absen;
    if (!s.checkedIn) {
        const ada = [s.checkin.fullscreen, s.checkin.connection, s.checkin.name];
        return ada.some(Boolean) ? k.belum(k.langkah.filter((_, i) => !ada[i]).join(", ")) : g.absent;
    }
    if (s.outSince !== null) return `${g.away} ${lama(now - s.outSince)}`;
    if (online === false) return g.off;
    if (view === "persiapan" || view === "setup") return k.masuk;
    if (v.state.cur && s.done[v.state.cur] !== undefined) return g.done;
    return bekerja(v.state, s, now) ? g.on : k.menunggu;
}

function Petak({
    lang,
    v,
    now,
    s,
    online,
    kemajuan,
    dipilih,
    onPilih,
}: {
    lang: Lang;
    v: ConsoleView;
    now: number;
    s: ConsoleSeat;
    online: boolean | null;
    kemajuan?: Kemajuan[number];
    dipilih: boolean;
    onPilih(): void;
}) {
    const t = RG[lang].con,
        k = KO[lang].kursi,
        { cur } = v.state,
        run = cur ? v.state.runs[cur] : undefined,
        usai = roomView(v.state, now).view === "finished";
    // The relay's last word moves the bar between two reads, only for the part running now.
    const maju = kemajuan && kemajuan.part === cur && kemajuan.answered > s.answered ? kemajuan : s;
    const kumpul = cur !== null && s.done[cur] !== undefined;
    // The running part's points if it has some, else the worst part's.
    const semua = Object.values(s.violations),
        ini = cur ? s.violations[cur] : undefined;
    const poin = ini?.points || Math.max(0, ...semua.map((x) => x?.points ?? 0)),
        tingkat = Math.max(0, ...semua.map((x) => x?.level ?? 0));
    const alasan = usai ? (s.pending.length ? ["keputusan"] : []) : attentionReasons(keTile(v, s, online));
    const sisa = run && run.state !== "ended" && s.seatId !== null && !kumpul ? seatLeft(run, s.seatId, now) : 0;
    return (
        <button
            type="button"
            className="pan-krs"
            aria-pressed={dipilih}
            data-nada={alasan.includes("keluar") ? "danger" : alasan.length ? "warn" : s.checkedIn ? undefined : "sepi"}
            onClick={onPilih}
        >
            <span className="font-mono text-[0.85rem] leading-6 text-muted">{String(s.no).padStart(2, "0")}</span>
            <b>{s.nama}</b>
            <span className="pan-krs__st">{status(lang, v, s, usai ? null : online, now)}</span>
            {run && !usai && s.checkedIn && maju.total > 0 && (
                <span className="pan-krs__maju" title={k.maju(maju.answered, maju.total)}>
                    <span>
                        <i style={{ width: `${kumpul ? 100 : (100 * maju.answered) / maju.total}%` }} />
                    </span>
                    <small>
                        {maju.answered}/{maju.total}
                    </small>
                </span>
            )}
            {(s.pending.length > 0 ||
                poin > 0 ||
                s.heldAt !== null ||
                s.extraMs > 0 ||
                v.notes.some((n) => n.candidateId === s.candidateId)) && (
                <span className="pan-krs__tanda">
                    {s.pending.length > 0 && <Badge tone="warn">{k.putuskan}</Badge>}
                    {poin > 0 && <Badge tone={tingkat >= 2 ? "danger" : "muted"}>{t.vio.points(poin)}</Badge>}
                    {s.heldAt !== null && <Badge tone="warn">{t.vio.tile.held}</Badge>}
                    {s.extraMs > 0 && (
                        <Badge tone="accent">
                            {k.tambah(Math.round(s.extraMs / MENIT), sisa > 0 ? lama(sisa, true) : null)}
                        </Badge>
                    )}
                    {v.notes.some((n) => n.candidateId === s.candidateId) && (
                        <NotePencilIcon role="img" aria-label={t.grid.noteMark} />
                    )}
                </span>
            )}
        </button>
    );
}

export default function Kursi({ lang, v, now, hadir, live, kemajuan, pilih, onPilih }: P) {
    const t = RG[lang].con.grid,
        k = KO[lang].kursi;
    const [f, setF] = useState<Filter>("semua");
    const usai = roomView(v.state, now).view === "finished";
    const isi = v.seats.map((s) => {
        const online = usai ? null : terhubung(hadir, live, s);
        return { s, online, tile: keTile(v, s, online) };
    });
    const n = countFilters(isi.map((x) => x.tile)),
        sum = summarize(isi.map((x) => x.tile));
    const tampil = isi.filter((x) => matchFilter(f, x.tile));
    // The seat in the worst shape first; every other filter keeps the order of the seats.
    if (f === "perhatian") tampil.sort((a, b) => attentionReasons(b.tile).length - attentionReasons(a.tile).length);
    const kerja = v.seats.filter((s) => bekerja(v.state, s, now)).length,
        lihat = !usai && live === "live" && hadir ? hadir.panitia.length : 0;
    return (
        <section className="pan-kursi" aria-label={k.judul}>
            <div className="pan-kursi__atas">
                <h4>{k.judul}</h4>
                <p className="small">
                    {[
                        k.ringkas(sum.masuk, sum.total),
                        kerja > 0 && k.kerja(kerja),
                        !usai && v.part !== null && sum.kumpul > 0 && k.kumpul(sum.kumpul),
                        lihat > 0 && t.panitia(lihat),
                    ]
                        .filter(Boolean)
                        .join(" · ")}
                </p>
            </div>
            {v.seats.length === 0 ? (
                <p className="small">{t.noSeats}</p>
            ) : (
                <>
                    <div className="pan-saring" role="group" aria-label={t.aria}>
                        {FILTERS.filter((x) => x === "semua" || x === f || n[x] > 0).map((x) => (
                            <button
                                key={x}
                                type="button"
                                className="chipbtn"
                                aria-pressed={x === f}
                                onClick={() => setF(x)}
                            >
                                {t.filters[x]} <span className="n">{n[x]}</span>
                            </button>
                        ))}
                    </div>
                    {tampil.length === 0 ? (
                        <p className="small">{t.empty}</p>
                    ) : (
                        <ul className="pan-krss">
                            {tampil.map(({ s, online }) => (
                                <li key={s.candidateId}>
                                    <Petak
                                        lang={lang}
                                        v={v}
                                        now={now}
                                        s={s}
                                        online={online}
                                        kemajuan={s.seatId !== null ? kemajuan[s.seatId] : undefined}
                                        dipilih={pilih === s.candidateId}
                                        onPilih={() => onPilih(s.candidateId)}
                                    />
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            )}
        </section>
    );
}
