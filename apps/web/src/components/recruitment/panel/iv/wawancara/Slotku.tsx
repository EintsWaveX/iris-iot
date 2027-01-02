/** My own hours in Wawancara or Mengajar: one card per hour with the CaAs I examine, where I stand by, and what I do as PJ. Nobody else's CaAs show here. */
import { useState } from "react";
import { QrCodeIcon, UserSwitchIcon } from "@phosphor-icons/react";
import { href, useTick, dict } from "../../../../../lib/app";
import { selisihJam } from "../../../../../lib/clock";
import type { Lang } from "../../../../../lib/language";
import type { Bi } from "../../../../../lib/recruitment/interview/interview";
import { isFail, recPost } from "../../../../../lib/recruitment/client";
import type {
    AturanDatang,
    IvBooth,
    IvMineResponse,
    IvMineSlot,
} from "../../../../../lib/recruitment/interview/client";
import Badge from "../../../../ui/Badge";
import Dialog from "../../../../ui/Dialog";
import StateView from "../../../../ui/StateView";
import { tgl } from "../../../waktu";
import { bilang, wib } from "../../jadwal/bantu";
import SetelanDialog from "../../SetelanDialog";
import PilihOrang from "../../tes/malam/PilihOrang";
import CatatanKhusus from "../CatatanKhusus";
import { IV, bi } from "../ivStrings";
import Datang from "../mengajar/Datang";
import { MG } from "../mengajar/mengajarStrings";
import { WV } from "./wawancaraStrings";

/** The words of Slotku in Wawancara: what one Asisten does at which hour. */
const ID = {
    kosong: "Kamu belum punya jadwal wawancara",
    kosongIsi: "Kalau Panitia memasang kamu sebagai penguji, siaga, atau PJ, jadwalnya muncul di sini.",
    berjalan: "Berjalan",
    hariIni: "Hari ini",
    lewat: (n: number) => `Sudah lewat (${n})`,
    peran: { penguji: "Penguji", siaga: "Siaga", pj_luar: "PJ luar", pj_dalam: "PJ dalam" },
    hadir: (t: string) => `Hadir ${t}`,
    belumHadir: "Belum hadir",
    bersama: (k: string) => `Bersama ${k}`,
    sendiri: "Belum ada pasangan",
    masuk: (a: number, b: number) => `${a} dari ${b} lembar masuk`,
    buka: "Buka Lembar",
    lihat: "Lihat Lembar",
    untuk: (a: string, n: string) => `${a} ${n}`,
    siaga: (r: string, k: string) =>
        k ? `Siaga di ${r}. Yang menguji: ${k}.` : `Siaga di ${r}. Belum ada yang menguji.`,
    siagaIsi: "Kamu bisa diminta menggantikan penguji yang tidak hadir.",
    siap: "Persiapan",
    tugas: "Tugas PJ",
    qr: "Layar QR",
    catatan: "Catatan",
    catatanUntuk: (n: string) => `Catatan khusus ${n}`,
    tanpaCaas: "Belum ada CaAs pada jam ini.",
    ganti: "Gantikan Penguji",
    gantiSub: "Untuk penguji yang mendadak tidak hadir. Yang izin sehari sebelumnya diganti lewat Jadwal.",
    gantiSiapa: "Siapa yang tidak hadir?",
    menguji: (n: string) => `Menguji ${n}`,
    gantiSelesai: (k: string) => `Kamu menggantikan ${k}.`,
    gantiGagal: {
        sudah_penguji: "Kamu sudah menguji di ruang ini.",
        bukan_penguji: "Penguji itu baru saja diganti orang lain. Lihat lagi.",
        tanpa_hak: "Kamu bukan PJ dalam ruang ini lagi.",
    } as Record<string, string>,
};
const EN: typeof ID = {
    kosong: "You have no interview shift yet",
    kosongIsi: "When the committee puts you down as an examiner, on standby or as PJ, the shift shows here.",
    berjalan: "Running",
    hariIni: "Today",
    lewat: (n) => `Past (${n})`,
    peran: { penguji: "Examiner", siaga: "Standby", pj_luar: "Outside PJ", pj_dalam: "Inside PJ" },
    hadir: (t) => `Here ${t}`,
    belumHadir: "Not here yet",
    bersama: (k) => `With ${k}`,
    sendiri: "No partner yet",
    masuk: (a, b) => `${a} of ${b} sheets in`,
    buka: "Open Sheet",
    lihat: "See Sheet",
    untuk: (a, n) => `${a}, ${n}`,
    siaga: (r, k) => (k ? `On standby in ${r}. Examining: ${k}.` : `On standby in ${r}. Nobody examines there yet.`),
    siagaIsi: "You may be asked to stand in for an examiner who does not come.",
    siap: "Before you start",
    tugas: "PJ duties",
    qr: "QR Screen",
    catatan: "Notes",
    catatanUntuk: (n) => `Special notes on ${n}`,
    tanpaCaas: "No CaAs at this hour yet.",
    ganti: "Stand In",
    gantiSub:
        "For an examiner who suddenly does not come. One who asked for leave the day before is replaced in Schedule.",
    gantiSiapa: "Who is missing?",
    menguji: (n) => `Examines ${n}`,
    gantiSelesai: (k) => `You stand in for ${k}.`,
    gantiGagal: {
        sudah_penguji: "You already examine in this room.",
        bukan_penguji: "Somebody else just replaced that examiner. Look again.",
        tanpa_hak: "You are no longer an inside PJ of this room.",
    },
};
const SL = dict({ id: ID, en: EN });

const VERDIK = ["lolos", "ragu", "cut"] as const;
const TONE = { lolos: "ok", ragu: "warn", cut: "danger" } as const;
type Jam = { slots: IvMineSlot[]; mulai: number; selesai: number };

/** What to tick off before the hour starts, kept in this browser only: by its text, since the list can be edited. */
function Persiapan({ lang, id, daftar }: { lang: Lang; id: number; daftar: Bi[] }) {
    const t = SL[lang],
        kunci = `iris:rec:prep:${id}`;
    const [on, setOn] = useState<unknown[]>(() => {
        try {
            const v: unknown = JSON.parse(localStorage.getItem(kunci) ?? "null");
            if (Array.isArray(v)) return v;
        } catch {
            /* no storage: start unticked */
        }
        return [];
    });
    const ubah = (x: string) => {
        const n = on.includes(x) ? on.filter((y) => y !== x) : [...on, x];
        setOn(n);
        try {
            localStorage.setItem(kunci, JSON.stringify(n));
        } catch {
            /* the tick still shows */
        }
    };
    return (
        <details className="pan-lipat">
            <summary>
                {t.siap}
                <span className="small num">
                    {daftar.filter((x) => on.includes(x.id)).length}/{daftar.length}
                </span>
            </summary>
            <ul className="pan-ivsiap">
                {daftar.map((x) => (
                    <li key={x.id}>
                        <label>
                            <input type="checkbox" checked={on.includes(x.id)} onChange={() => ubah(x.id)} />
                            {bi(x, lang)}
                        </label>
                    </li>
                ))}
            </ul>
        </details>
    );
}

type Tahap = "wawancara" | "mengajar";
export default function Slotku({
    lang,
    stage,
    data,
    hariIni,
    qr,
    qrShift,
    buka,
    refresh,
}: {
    lang: Lang;
    stage: Tahap;
    data: IvMineResponse;
    hariIni: string;
    qr: boolean;
    qrShift: boolean;
    buka(id: number): void;
    refresh(): void;
}) {
    const ajar = data.template.ajar,
        m = MG[lang],
        t = { ...SL[lang], ...(ajar && m.slotku) },
        v1 = IV(lang).mine;
    const namaTim = (k: string) => {
        const p = ajar?.peran.find((x) => x.key === k);
        return p ? bi(p.label, lang) : (t.peran[k as keyof typeof t.peran] ?? k);
    };
    const now = useTick(30_000) + selisihJam();
    const [ganti, setGanti] = useState<IvMineSlot[] | null>(null);
    const [catat, setCatat] = useState<{ id: number; nama: string } | null>(null);
    if (!data.slots.length)
        return (
            <div className="pan-kosong">
                <StateView kind="empty" title={t.kosong} body={t.kosongIsi} />
            </div>
        );
    const kunci = (s: IvMineSlot) => `${s.startsAt}|${s.endsAt}`;
    const semua: Jam[] = [...new Set(data.slots.map(kunci))].sort().map((k) => {
        const slots = data.slots.filter((s) => kunci(s) === k);
        return { slots, mulai: Date.parse(slots[0].startsAt), selesai: Date.parse(slots[0].endsAt) };
    });
    // An hour is behind me once it is over and every sheet of mine is in; a CaAs with a case needs none.
    const beres = (j: Jam) =>
        now > j.selesai &&
        j.slots.every((s) => s.role !== "penguji" || s.booths.every((b) => !b.mine || b.mineSent || b.case?.status));
    const kini = semua.filter((j) => !beres(j)),
        lewat = semua.filter(beres);

    /** Whoever examines a CaAs, or is the PJ Shift, notes their arrival on the day, until the sheet is sent. */
    const tiba = (s: IvMineSlot, b: IvBooth) => (
        <Datang
            lang={lang}
            c={{ id: b.candidate!.id, nama: b.candidate!.nama, here: b.here, case: b.case }}
            mulai={s.startsAt}
            eventId={s.eventId}
            aturan={data.template as AturanDatang}
            boleh={wib(s.startsAt).tanggal === hariIni && !b.mineSent}
            hadir
            refresh={refresh}
        />
    );
    const caas = (s: IvMineSlot, b: IvBooth, jalan: boolean) => {
        const c = b.candidate!,
            teman = b.pair.filter((k) => k !== data.me.kode);
        return (
            <li key={`${s.id}-${c.id}`}>
                <span>
                    <b>{c.nama}</b>
                    <small className="num">{[s.room, c.kode ?? c.nim, c.kelas].filter(Boolean).join(" · ")}</small>
                    <small>
                        {teman.length ? t.bersama(teman.join(", ")) : t.sendiri}
                        {!ajar && ` · ${t.masuk(b.sent, b.need)}`}
                    </small>
                </span>
                {ajar ? (
                    <>
                        {b.varian && <Badge tone="accent">{`${m.varian.nama} ${b.varian}`}</Badge>}
                        {tiba(s, b)}
                    </>
                ) : b.here ? (
                    <Badge tone="ok">{t.hadir(wib(b.here).jam)}</Badge>
                ) : (
                    jalan && <Badge tone="muted">{t.belumHadir}</Badge>
                )}
                {!ajar && b.case?.status && (
                    <Badge tone={b.case.status === "gugur" ? "danger" : "warn"}>
                        {b.case.status === "gugur" ? v1.caseGugur : v1.caseSusulan}
                    </Badge>
                )}
                {b.verdict && (!ajar || b.mineSent) && (
                    <Badge tone={TONE[b.verdict]}>
                        {ajar ? bi(ajar.hasil[VERDIK.indexOf(b.verdict)], lang) : v1.verdict[b.verdict]}
                    </Badge>
                )}
                <button
                    type="button"
                    className={`btn${jalan && !b.mineSent && !b.case?.status ? " btn--primary" : ""}`}
                    aria-label={t.untuk(b.mineSent ? t.lihat : t.buka, c.nama)}
                    onClick={() => buka(c.id)}
                >
                    {b.mineSent ? t.lihat : t.buka}
                </button>
            </li>
        );
    };
    const pj = (slots: IvMineSlot[], peran: string, hariItu: boolean) => {
        if (!slots.length) return null;
        const luar = peran === "pj_luar",
            dalam = peran === "pj_dalam";
        // Whoever I examine myself has the notes in their sheet already.
        const orang = slots.flatMap((s) =>
            s.booths.flatMap((b) => (b.candidate && !b.mine ? [{ s, b, room: s.room, ...b.candidate }] : [])),
        );
        const tugas = luar ? data.template.tugasLuar : dalam ? data.template.tugasDalam : [];
        // Somebody who examines in a room cannot also stand in for an examiner of it.
        const bisa = slots.filter((s) => s.penguji.length && !s.penguji.some((p) => p.nim === data.me.nim));
        return (
            <div key={peran} className="pan-ivpj">
                <p className="pan-ivpj__h">
                    <b>{namaTim(peran)}</b> <span className="small">{slots.map((s) => s.room).join(", ")}</span>
                </p>
                {tugas.length > 0 && (
                    <details className="pan-lipat">
                        <summary>{t.tugas}</summary>
                        <ul className="pan-ivtugas">
                            {tugas.map((x) => (
                                <li key={x.id}>{bi(x, lang)}</li>
                            ))}
                        </ul>
                    </details>
                )}
                {(data.template.catatan || (ajar && luar)) &&
                    (orang.length ? (
                        <ul className="pan-baris">
                            {orang.map((c) => (
                                <li key={c.id}>
                                    <span>
                                        <b>{c.nama}</b>
                                        <small className="num">{[c.room, c.kode ?? c.nim].join(" · ")}</small>
                                    </span>
                                    {ajar ? (
                                        tiba(c.s, c.b)
                                    ) : (
                                        <button
                                            type="button"
                                            className="btn btn--small"
                                            aria-label={t.catatanUntuk(c.nama)}
                                            onClick={() => setCatat(c)}
                                        >
                                            {t.catatan}
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    ) : slots.every((s) => !s.booths.length) ? (
                        <p className="small">{t.tanpaCaas}</p>
                    ) : null)}
                {hariItu && (luar ? qr || qrShift : dalam && bisa.length > 0) && (
                    <div className="acts">
                        {luar ? (
                            <a className="btn" href={href(lang, "/recruitment/qr")}>
                                <QrCodeIcon aria-hidden="true" />
                                {t.qr}
                            </a>
                        ) : (
                            <button type="button" className="btn" onClick={() => setGanti(bisa)}>
                                <UserSwitchIcon aria-hidden="true" />
                                {t.ganti}
                            </button>
                        )}
                    </div>
                )}
            </div>
        );
    };
    const kartu = (j: Jam) => {
        const jalan = now >= j.mulai && now <= j.selesai,
            hari = wib(j.slots[0].startsAt).tanggal;
        const uji = j.slots
            .filter((s) => s.role === "penguji")
            .flatMap((s) => s.booths.filter((b) => b.mine && b.candidate).map((b) => caas(s, b, jalan)));
        const dari = (r: IvMineSlot["role"]) => j.slots.filter((s) => s.role === r);
        return (
            <section
                key={j.mulai + j.selesai}
                className="card pan-malam pan-ivslot"
                data-kini={jalan || undefined}
                aria-label={`${tgl(hari, lang)}, ${wib(j.slots[0].startsAt).jam}`}
            >
                <div className="card__head">
                    <h3>{WV[lang].jam(wib(j.slots[0].startsAt).jam, wib(j.slots[0].endsAt).jam)}</h3>
                    {jalan && <Badge tone="accent">{t.berjalan}</Badge>}
                    <span className="small">{hari === hariIni ? t.hariIni : tgl(hari, lang)}</span>
                </div>
                {ajar && now < j.mulai && (
                    <p className="small">
                        {m.datangPukul(wib(new Date(j.mulai - ajar.datang * 60_000).toISOString()).jam)}
                    </p>
                )}
                {uji.length > 0 && <ul className="pan-baris">{uji}</ul>}
                {dari("siaga").map((s) => (
                    <p key={s.id}>
                        {t.siaga(s.room, s.penguji.map((p) => p.kode).join(", "))}{" "}
                        <span className="small">{t.siagaIsi}</span>
                    </p>
                ))}
                {(ajar?.peran.map((x) => x.key) ?? ["pj_luar", "pj_dalam"]).map((k) =>
                    pj(dari(k), k, hari === hariIni),
                )}
                {now < j.mulai && uji.length > 0 && data.template.siap.length > 0 && (
                    <Persiapan lang={lang} id={j.slots[0].id} daftar={data.template.siap} />
                )}
            </section>
        );
    };
    return (
        <>
            {kini.length > 0 && <div className="pan-malams">{kini.map(kartu)}</div>}
            {lewat.length > 0 && (
                <details className="pan-lipat pan-ivlewat" open={!kini.length}>
                    <summary>{t.lewat(lewat.length)}</summary>
                    <div className="pan-malams">{lewat.map(kartu)}</div>
                </details>
            )}
            {ganti && (
                <Ganti
                    lang={lang}
                    stage={stage}
                    sub={t.gantiSub}
                    slots={ganti}
                    onClose={() => setGanti(null)}
                    refresh={refresh}
                />
            )}
            {catat && (
                <Dialog open onClose={() => setCatat(null)} title={catat.nama} size="wide" lang={lang}>
                    <CatatanKhusus stage={stage} id={catat.id} lang={lang} />
                </Dialog>
            )}
        </>
    );
}

/** An inside PJ takes the seat of an examiner who did not come, with every CaAs that examiner had in the room. */
function Ganti({
    lang,
    stage,
    sub,
    slots,
    onClose,
    refresh,
}: {
    lang: Lang;
    stage: Tahap;
    sub: string;
    slots: IvMineSlot[];
    onClose(): void;
    refresh(): void;
}) {
    const t = SL[lang];
    const [siapa, setSiapa] = useState("");
    const orang = slots.flatMap((s) =>
        s.penguji.map((p) => ({
            nim: `${s.id}:${p.nim}`,
            kode: p.kode,
            nama: `${s.room} · ${t.menguji(s.booths.flatMap((b) => (b.candidate && b.pair.includes(p.kode) ? [b.candidate.nama] : [])).join(", "))}`,
        })),
    );
    async function kirim() {
        const p = orang.find((x) => x.nim === siapa);
        if (!p) return t.gantiSiapa;
        const [slotId, from] = siapa.split(":"),
            r = await recPost<{ ok: true }>("iv-standin", { stage, slotId: Number(slotId), from });
        refresh();
        if (isFail(r)) return t.gantiGagal[r.kode] ?? false;
        bilang(t.gantiSelesai(p.kode));
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={t.ganti}
            sub={sub}
            kotor={false}
            selalu
            simpan={t.ganti}
            kirim={kirim}
            onClose={onClose}
        >
            <PilihOrang
                lang={lang}
                label={t.gantiSiapa}
                hint=""
                people={orang}
                value={siapa ? [siapa] : []}
                onChange={(x) => setSiapa(x.at(-1) ?? "")}
            />
        </SetelanDialog>
    );
}
