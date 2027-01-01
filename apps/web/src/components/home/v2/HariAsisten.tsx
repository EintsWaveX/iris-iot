/** An asisten's top on Beranda: today's slots as the Konsol draws them, and one card for what matters now. Everything else is in the Konsol. */
import { getJson, href, MODUL_NAMA, tanggalPanjang, type Me } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import { SLOT_MULAI } from "../../../lib/jadwal";
import { hariDariTanggal } from "../../../lib/jadwal-parser";
import { jamServer, useMenitWib } from "../../../lib/jam";
import type { Lang } from "../../../lib/kelas";
import { hariKonsol, slotKini, tunggu, type Beranda } from "../../../lib/konsol-home";
import { hariLabel, kelasLabel, modulLabel } from "../../../lib/labels";
import { useDirektori } from "../../../lib/people";
import { jumlahBantuan, useBantuan } from "../../console/HelpCard";
import { H as HX } from "../../console/homeStrings";
import { D } from "../../console/dayStrings";
import Hari from "../../console/home/Hari";
import { HV } from "../../console/home/homeV2Strings";
import { cekSiap, daftar } from "../../console/home/siap";
import type { Lab } from "../../module/v2/Langit";
import { namaGrup } from "../../schedule/v2/Kode";
import { gantiLabel } from "../../ui/PillGanti";
import Badge from "../../v2/Badge";
import PageHeader from "../../v2/PageHeader";
import StateView from "../../v2/StateView";
import { H } from "../homeStrings";
import { BR } from "./berandaStrings";

/** `lab`: the session running now, null when none, undefined until it is known. `pegang`: the groups I hold in it. */
export default function HariAsisten({
    lang,
    me,
    lab,
    pegang,
}: {
    lang: Lang;
    me: Me;
    lab: Lab | null | undefined;
    pegang: number[];
}) {
    const v = HV[lang];
    const h = H[lang];
    const d = D[lang];
    const menit = useMenitWib();
    const dir = useDirektori();
    const bantuan = useBantuan();
    const poll = usePoll(
        () =>
            getJson<{ ok: boolean } & Beranda>("/api/session/beranda").then((x) =>
                x.ok ? x : Promise.reject(new Error("beranda")),
            ),
        120_000,
        true,
        ["sesi", "jadwal", "tim", "nilai", "roster", "server", "akses", "presentasi"],
    );
    const b = poll.data;
    const aku = (me.kode ?? "").toUpperCase();
    const nama = (k: string) => {
        const a = [...dir.byNim.values()].find((x) => x.kode?.toUpperCase() === k);
        return a ? `${a.nama} (${k})` : k;
    };
    const hari = b ? hariKonsol(b, menit, aku) : [];
    const kini = b && slotKini(b, hari);
    const buka = hari.find((s) => s.state === "now" && s.mine && !s.kosong);
    const antre = b ? tunggu(b) : null;
    const menunggu = antre ? antre.hariIni.length + antre.lalu.length + jumlahBantuan(bantuan.data) : 0;
    const siap = b && buka ? cekSiap(b, buka.slot, false, HX[lang], lang) : [];
    const konsol = href(lang, "/session");
    const kelompok = (n: number[]) =>
        daftar(
            n.map((x) => namaGrup(x, lang)),
            h.and,
        );
    const kapan = (x: { tanggal: string; slot: number }) =>
        `${hariLabel(hariDariTanggal(x.tanggal), lang)} · ${SLOT_MULAI[x.slot]}`;
    // While a session runs: my slot after it.
    const nanti =
        b &&
        lab &&
        slotKini(
            b,
            hari.filter((s) => s.state !== "live"),
        );
    const sisa = lab
        ? Math.max(0, Math.ceil((Date.parse(lab.mulaiPada) + lab.durasiMenit * 60_000 - jamServer()) / 60_000))
        : 0;
    return (
        <>
            <PageHeader
                title={v.greet(me.nama.split(" ")[0]!)}
                eyebrow={b ? tanggalPanjang(b.tanggal, lang) : undefined}
                action={
                    <div className="acts">
                        {menunggu > 0 && (
                            <a className="btn ber9__antre" href={konsol}>
                                {d.waiting(menunggu)}
                            </a>
                        )}
                        <a className="btn" href={href(lang, "/schedule")}>
                            {d.schedule}
                        </a>
                        <a className="btn btn--primary" href={konsol}>
                            {lab ? d.openBoard : d.openConsole}
                        </a>
                    </div>
                }
            />
            {!b ? (
                poll.errors ? (
                    <StateView
                        kind="error"
                        title={BR[lang].hariGagal}
                        action={
                            <button type="button" className="btn btn--primary" onClick={poll.refresh}>
                                {BR[lang].ulang}
                            </button>
                        }
                    />
                ) : (
                    <div className="band9--tunggu h-80 rounded-card" aria-busy="true" />
                )
            ) : (
                <>
                    <Hari
                        hari={hari}
                        sel={kini?.lagi === 0 ? kini.slot : 0}
                        onPick={() => location.assign(konsol)}
                        aku={aku}
                        nama={nama}
                        lang={lang}
                        label={v.today(hariLabel(b.hari, lang))}
                    />
                    {lab === undefined ? (
                        <div className="card band9 band9--tunggu" aria-busy="true" />
                    ) : (
                        <section className="card band9" aria-labelledby="ber-aku">
                            {lab ? (
                                <div>
                                    <p className="band9__tanda">
                                        <Badge tone="ok">{h.running}</Badge>
                                        <span className="tag">{kelasLabel(lab.kelas, lang)}</span>
                                        <span className="tag">{h.left(sisa)}</span>
                                    </p>
                                    <h2 id="ber-aku">
                                        {modulLabel(lab.modul, lang)} · {MODUL_NAMA[lab.modul]}
                                    </h2>
                                    <p>
                                        {pegang.length ? h.hold(kelompok(pegang.map((x) => x - lab.dari))) : h.holdNone}{" "}
                                        {nanti && h.nextSlot(kapan(nanti))}
                                    </p>
                                </div>
                            ) : buka ? (
                                <div>
                                    <p className="band9__tanda">
                                        <Badge tone="ok">{d.windowOpen}</Badge>
                                        <span className="tag">
                                            {v.slot(buka.slot)} · {SLOT_MULAI[buka.slot]}
                                        </span>
                                        <span className="tag">
                                            {d.clockOpenUntil} {buka.tutup}
                                        </span>
                                    </p>
                                    <h2 id="ber-aku">{d.canStartNow}</h2>
                                    <p>{d.readyLine(siap.filter((x) => x.ok).length, siap.length)}</p>
                                </div>
                            ) : kini ? (
                                <div>
                                    <p className="eyebrow">{h.nextTitle}</p>
                                    <h2 id="ber-aku">{kapan(kini)}</h2>
                                    <p className="band9__tanda">
                                        <Badge tone="muted">
                                            {kini.lagi === 0
                                                ? h.today
                                                : kini.lagi === 1
                                                  ? h.tomorrow
                                                  : h.inDays(kini.lagi)}
                                        </Badge>
                                        <span className="tag">{kelasLabel(kini.kelas, lang)}</span>
                                        {kini.kelompok.length > 0 && (
                                            <span className="tag">{kelompok(kini.kelompok)}</span>
                                        )}
                                        {kini.kursi
                                            .filter((x) => x.ganti)
                                            .map((x) => (
                                                <span key={x.nomor} className="tag">
                                                    {gantiLabel(x.ganti!, lang)}
                                                </span>
                                            ))}
                                    </p>
                                </div>
                            ) : (
                                <div>
                                    <p className="eyebrow">{h.nextTitle}</p>
                                    <h2 id="ber-aku">{h.noSlot}</h2>
                                </div>
                            )}
                        </section>
                    )}
                </>
            )}
        </>
    );
}
