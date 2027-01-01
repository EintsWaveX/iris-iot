/**
 * The interview sheet of one CaAs, a page of the panel. The examiners fill one document together: answers, conclusions and
 * verdict are shared and save themselves; each one's levels stay their own until everybody has sent. Three steps, and a
 * gap never blocks quietly: pressing send with something missing leads to it.
 */
import { useRef, useState } from "react";
import { ArrowLeftIcon, ArrowRightIcon, PencilSimpleIcon, WarningIcon } from "@phosphor-icons/react";
import { useTick } from "../../../../../../lib/app";
import { adaBelumSimpan } from "../../../../../../lib/belum-simpan";
import { selisihJam } from "../../../../../../lib/jam";
import type { Lang } from "../../../../../../lib/kelas";
import { isFail, recPost } from "../../../../../../lib/recruitment/client";
import { sheetMissing, sheetScore } from "../../../../../../lib/recruitment/interview";
import type { IvMineSlot, IvSheetResponse } from "../../../../../../lib/recruitment/iv-client";
import Badge from "../../../../../v2/Badge";
import Confirm from "../../../../../v2/Confirm";
import HoldButton from "../../../../../v2/HoldButton";
import Tabs from "../../../../../v2/Tabs";
import { tgl } from "../../../../waktu";
import { bilang, depan, wib } from "../../../jadwal/bantu";
import { ED, fmtEdit } from "../../editedStrings";
import { IV } from "../../ivStrings";
import { LM } from "../../lembarStrings";
import { RK } from "../../rekamStrings";
import { adaCatatanBelum } from "../../CatatanKhusus";
import VoiceRecorder from "../../VoiceRecorder";
import { WV } from "../wawancaraStrings";
import { grupKartu, useKartuku } from "./kartu";
import { teksKasus } from "./Kasus";
import Keputusan from "./Keputusan";
import Kesimpulan from "./Kesimpulan";
import { LB } from "./lembarKata";
import Pertanyaan from "./Pertanyaan";
import { Berkas, Muat, statusSimpan } from "./Rangka";
import Terkirim from "./Terkirim";
import { useLembar } from "./useLembar";
import type { SheetProps } from "../../TahapIv";

const W = "wawancara";
const lama = (s: number) =>
    [...(s >= 3600 ? [Math.floor(s / 3600)] : []), Math.floor((s % 3600) / 60), s % 60]
        .map((n, i) => (i ? String(n).padStart(2, "0") : n))
        .join(":");

/** How long it has been going, against the plan and the limit. */
function Waktu({ lang, mulai, tpl }: { lang: Lang; mulai: string; tpl: IvSheetResponse["template"] }) {
    const L = LM[lang],
        s = Math.max(0, Math.floor((useTick(1000) + selisihJam() - Date.parse(mulai)) / 1000)),
        lewat = s > tpl.maxMinutes * 60;
    return (
        <span
            className="pan-lwjam"
            role="timer"
            aria-label={L.clock}
            data-nada={lewat ? "danger" : s > tpl.minutes * 60 ? "warn" : undefined}
        >
            <b>{lama(s)}</b>
            <span className="small">
                {lewat
                    ? L.overMax
                    : `${L.clockOf(LB[lang].menit(tpl.minutes))}, ${L.clockMax(LB[lang].menit(tpl.maxMinutes))}`}
            </span>
        </span>
    );
}

export default function Lembar({
    lang,
    buka,
    langkah: pindah,
    slots,
    kembali,
    tutup,
    bolehkan,
}: SheetProps & { slots: readonly IvMineSlot[] }) {
    const { id, lihat } = buka,
        L = LM[lang],
        t = LB[lang],
        w = IV(lang);
    const s = useLembar(W, id, lihat),
        kartuku = useKartuku(id),
        { d, isi } = s;
    const [ubah, setUbah] = useState(false),
        [tanya, setTanya] = useState<"teks" | "rekam" | null>(null);
    const akar = useRef<HTMLDivElement>(null);

    const keluar = async () => {
        const ok = await s.simpan();
        if (ok && !adaBelumSimpan()) tutup();
        else setTanya(ok && !adaCatatanBelum(W, id) ? "rekam" : "teks");
    };
    const balik = (
        <button type="button" className="btn btn--ghost pan-ivbalik" onClick={() => void keluar()}>
            <ArrowLeftIcon aria-hidden="true" />
            {kembali}
        </button>
    );
    if (!d)
        return (
            <div className="pan-lw">
                {balik}
                <Muat lang={lang} s={s} />
            </div>
        );

    const tulis = !lihat && !d.locked && s.keadaan !== "ditolak",
        menilai = d.penguji && !lihat,
        dikirim = !!d.mine.sentAt && menilai;
    const tpl = d.template,
        grup = grupKartu(d, isi, kartuku, tulis, lang),
        kasus = d.shared?.case;
    const langkah =
        buka.langkah === "simpul" || buka.langkah === "putus" ? buka.langkah : grup.length ? "tanya" : "simpul";
    const kini = grup.find((g) => g.key === buka.langkah) ?? grup[0],
        ke = grup.indexOf(kini);
    const kosong = grup.reduce((n, g) => n + g.soal.length - g.selesai, 0);
    const kurang = sheetMissing(isi, tpl.params),
        kurangSimpul = kurang.filter((k) => k !== "verdict" && (menilai || k.startsWith("cl-"))).length;

    const gagal = (kode: string) => bilang(w.err[kode] ?? t.gagal, "danger");
    const kirim = async () => {
        if (kurang.length) {
            pindah(kurang[0] === "verdict" ? "putus" : "simpul");
            setTimeout(
                () =>
                    akar.current
                        ?.querySelector<HTMLElement>(`[data-key="${kurang[0]}"] :is(button, textarea)`)
                        ?.focus(),
                80,
            );
            return;
        }
        if (!(await s.simpan())) return bilang(w.sheet.saveFail, "warn");
        const r = await recPost<{ ok: true }>("iv-sheet-send", { stage: W, id });
        if (isFail(r)) gagal(r.kode);
        else setUbah(false);
        s.muat();
    };
    const tarik = async () => {
        const r = await recPost<{ ok: true }>("iv-sheet-reopen", { stage: W, id });
        if (isFail(r)) gagal(r.kode);
        else
            bilang(
                L.withdrawn(
                    d.pair
                        .filter((p) => p.nim !== d.me)
                        .map((p) => p.kode)
                        .join(", "),
                ),
                "warn",
            );
        s.muat();
    };
    const mulai = async () => {
        const r = await recPost<{ ok: true }>("iv-sheet-save", {
            stage: W,
            id,
            shared: { start: true },
        });
        if (isFail(r)) gagal(r.kode);
        s.muat();
    };
    const batalKasus = async () => {
        const r = await recPost<{ ok: true }>("iv-case-clear", { stage: W, id });
        if (isFail(r))
            bilang(r.kode === ("sudah_susulan" as string) ? t.kasusSudahSusulan : (w.err[r.kode] ?? t.gagal), "danger");
        else bilang(t.kasusBatal);
        s.muat();
    };

    const status = lihat
        ? L.viewOnly
        : d.locked
          ? w.sheet.locked
          : (statusSimpan(lang, s) ?? (dikirim ? L.sentAt(wib(d.mine.sentAt!).jam) : d.shared ? t.sendiri : L.empty));
    const lanjut = langkah === "tanya" && grup[ke + 1],
        usai = dikirim && !ubah;

    return (
        <div className="pan-lw" ref={akar}>
            {balik}
            <header className="pan-lw__kepala">
                <div>
                    <h2>{d.candidate.nama}</h2>
                    <p className="small pan-lw__siapa">
                        {[
                            d.candidate.kode ?? d.candidate.nim,
                            d.candidate.kelas,
                            ...(d.slot
                                ? [
                                      d.slot.room,
                                      `${tgl(wib(d.slot.startsAt).tanggal, lang)}, ${WV[lang].jam(wib(d.slot.startsAt).jam, wib(d.slot.endsAt).jam)}`,
                                  ]
                                : [t.tanpaJadwal]),
                        ].join(" · ")}
                    </p>
                    <p className="flex flex-wrap items-center gap-2 mt-1">
                        {d.here && <Badge tone="ok">{L.here(wib(d.here).jam)}</Badge>}
                        {d.pair.map((p) => (
                            <Badge key={p.nim} tone={p.nim === d.me ? "accent" : "muted"}>
                                {p.kode}
                            </Badge>
                        ))}
                        {d.mine.editedAt && (
                            <span className="small">
                                {ED[lang].mark(fmtEdit(d.mine.editedAt, lang), d.mine.edits || 1)}
                            </span>
                        )}
                    </p>
                </div>
                <div className="flex flex-wrap items-start gap-3">
                    <Berkas lang={lang} files={d.files} />
                    {lihat && d.penuh && !d.locked && (
                        <button type="button" className="btn" onClick={bolehkan}>
                            <PencilSimpleIcon aria-hidden="true" />
                            {t.ubah}
                        </button>
                    )}
                    {menilai && (
                        <VoiceRecorder
                            lang={lang}
                            id={id}
                            disabled={!tulis || usai}
                            onStart={() => s.ubah((x) => ({ ...x, recording: true }))}
                        />
                    )}
                    {d.shared?.startedAt
                        ? !usai && !lihat && <Waktu lang={lang} mulai={d.shared.startedAt} tpl={tpl} />
                        : tulis && (
                              <button type="button" className="btn btn--primary" onClick={() => void mulai()}>
                                  {L.start}
                              </button>
                          )}
                </div>
            </header>
            {s.keadaan === "ditolak" && (
                <div className="pan-catat" role="alert">
                    <WarningIcon aria-hidden="true" />
                    <span>{t.ditolak(t.kenapa[s.alasan as "terkunci"] ?? t.kenapa.lain)}</span>
                </div>
            )}
            {d.locked && !lihat && s.keadaan !== "ditolak" && (
                <div className="pan-catat">
                    <WarningIcon aria-hidden="true" />
                    <span>{t.terkunci}</span>
                </div>
            )}
            {kasus?.status && (
                <div className="pan-catat">
                    <WarningIcon aria-hidden="true" />
                    <span>
                        <b>
                            {kasus.status === "gugur"
                                ? L.caseGugur(depan(d.candidate.nama))
                                : L.caseSusulan(depan(d.candidate.nama))}
                        </b>{" "}
                        {teksKasus(lang, kasus.note, d.makeup)} {L.caseConfirm}
                    </span>
                    {tulis && (
                        <button type="button" className="btn btn--small" onClick={() => void batalKasus()}>
                            {L.caseUndo}
                        </button>
                    )}
                </div>
            )}
            {usai ? (
                <Terkirim
                    lang={lang}
                    s={s}
                    slots={slots}
                    tulis={tulis}
                    ubah={() => setUbah(true)}
                    tutup={() => void keluar()}
                />
            ) : (
                <>
                    <Tabs
                        label={L.stepsAria}
                        value={langkah}
                        onChange={(x) => pindah(x === "tanya" ? (kini?.key ?? "") : x)}
                        tabs={[
                            ...(grup.length
                                ? [{ id: "tanya", label: L.steps[0], ...(kosong && !lihat && { n: kosong }) }]
                                : []),
                            {
                                id: "simpul",
                                label: L.steps[1],
                                ...(kurangSimpul && !lihat && { n: kurangSimpul }),
                            },
                            { id: "putus", label: L.steps[2], ...(!isi.verdict && !lihat && { n: 1 }) },
                        ]}
                    />
                    {langkah === "tanya" ? (
                        <Pertanyaan
                            lang={lang}
                            s={s}
                            grup={grup}
                            kini={kini}
                            pilih={pindah}
                            kartuku={kartuku}
                            tulis={tulis}
                        />
                    ) : langkah === "simpul" ? (
                        <Kesimpulan lang={lang} s={s} tulis={tulis} menilai={menilai} />
                    ) : (
                        <Keputusan
                            lang={lang}
                            s={s}
                            tulis={tulis}
                            baca={lihat}
                            menilai={menilai}
                            kosong={kosong}
                            kurang={kurangSimpul}
                            batalKasus={() => void batalKasus()}
                        />
                    )}
                    <div className="savebar pan-lwbar">
                        <span role="status">{status}</span>
                        {menilai && tpl.params.every((p) => isi.levels[p.key] != null) && (
                            <span className="small">
                                {L.mySheet} <b className="num">{sheetScore(isi.levels, tpl.params, tpl.floor)}</b>
                                /100
                            </span>
                        )}
                        <span className="acts">
                            {dikirim && tulis && (
                                <button type="button" className="btn" onClick={() => void tarik()}>
                                    {L.withdraw}
                                </button>
                            )}
                            {(langkah !== "tanya" ? grup.length > 0 || langkah === "putus" : ke > 0) && (
                                <button
                                    type="button"
                                    className="btn"
                                    onClick={() =>
                                        pindah(
                                            langkah === "putus"
                                                ? "simpul"
                                                : langkah === "simpul"
                                                  ? grup.at(-1)!.key
                                                  : grup[ke - 1].key,
                                        )
                                    }
                                >
                                    <ArrowLeftIcon aria-hidden="true" />
                                    {L.prev}
                                </button>
                            )}
                            {langkah !== "putus" ? (
                                <button
                                    type="button"
                                    className="btn btn--primary"
                                    onClick={() =>
                                        pindah(langkah === "simpul" ? "putus" : lanjut ? lanjut.key : "simpul")
                                    }
                                >
                                    {lanjut
                                        ? `${L.next}: ${lanjut.nama}`
                                        : langkah === "simpul"
                                          ? L.toVerdict
                                          : L.toConcl}
                                    <ArrowRightIcon aria-hidden="true" />
                                </button>
                            ) : dikirim ? (
                                <button type="button" className="btn btn--primary" onClick={() => setUbah(false)}>
                                    {t.usaiTanpaVideo}
                                </button>
                            ) : menilai && tulis ? (
                                kurang.length ? (
                                    <button type="button" className="btn btn--primary" onClick={() => void kirim()}>
                                        {L.sendLeft(kurang.length)}
                                    </button>
                                ) : (
                                    <HoldButton label={L.sendHold} utama onHeld={() => void kirim()} />
                                )
                            ) : null}
                        </span>
                    </div>
                </>
            )}
            {tanya && (
                <Confirm
                    title={L.unsavedTitle}
                    body={tanya === "teks" ? L.unsavedBody : RK[lang].leave}
                    no={t.tetap}
                    yes={L.closeAnyway}
                    danger
                    onYes={tutup}
                    onNo={() => setTanya(null)}
                    lang={lang}
                />
            )}
        </div>
    );
}
