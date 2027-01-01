/** The Konsol's band after a session (mockup 04 selesai, diakhiri-lain): when and how it ended, resuming it, and the four steps left. */
import { useState, type CSSProperties } from "react";
import {
    ArrowLeftIcon,
    CalendarPlusIcon,
    CheckIcon,
    ClockCounterClockwiseIcon,
    DotsThreeIcon,
    FileTextIcon,
    HardDrivesIcon,
    StopCircleIcon,
    UserCheckIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import * as RadixPopover from "@radix-ui/react-popover";
import { getJson, href, HttpError, jamMenit, postJson } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { jamServer } from "../../lib/jam";
import type { Lang } from "../../lib/kelas";
import { hariTanggal } from "../../lib/konsol-band";
import {
    lanjutSampai,
    langkahSelesai,
    sebutKelompok,
    belumDikirim,
    type AksiSelesai,
    type SelesaiFacts,
} from "../../lib/konsol-selesai";
import { kelompokLabel, modulLabel } from "../../lib/labels";
import { caraLanjut } from "../../lib/sesi-paralel";
import Dialog from "../ui/Dialog";
import { AFTER } from "./afterStrings";
import type { SesiBerjalan } from "./PilihSesi";
import { R } from "./runStrings";
import { kirimSeelabs } from "./seelabs/data";
import { MoreRow } from "./SessionBar";
import { pesan, type Strings } from "./strings";
import type { SesiSelesai } from "./types";

interface Props {
    t: Strings;
    lang: Lang;
    sesi: SesiSelesai;
    /** Null while the scores are still on their way. `umpan` is asked here. */
    facts: Omit<SelesaiFacts, "umpan"> | null;
    /** The code of who ended it, unless that was me. */
    oleh: string | null;
    /** I hold a group here. */
    pegang: boolean;
    berjalan: SesiBerjalan[];
    now: number;
    onOpen: (g: number) => void;
    onResumed: () => void;
    onChanged: () => void;
    onNext: () => void;
    onSeelabs: () => void;
    onServer: () => void;
    onHelp: () => void;
    onHome: () => void;
}

export default function SelesaiBar({ t, lang, sesi, facts, oleh, pegang, berjalan, now, ...on }: Props) {
    const a = AFTER[lang];
    const r = R[lang];
    const [more, setMore] = useState(false);
    const [tanya, setTanya] = useState(false);
    const [busy, setBusy] = useState(false);
    const [kembali, setKembali] = useState<string | null>(null);
    const umpan = usePoll(
        () =>
            getJson<{ ok: boolean; ringkasan: { jumlah: number } }>(
                `/api/session/feedback?scope=lab&sesiId=${sesi.id}`,
            ),
        60_000,
        true,
        ["umpan"],
        0,
        sesi.id,
    );
    const jam = sesi.selesaiPada ? jamMenit(sesi.selesaiPada) : "";
    const tot = sesi.jenis === "tot";
    const lengkap: SelesaiFacts | null = facts && {
        ...facts,
        umpan: umpan.data?.ok ? { masuk: umpan.data.ringkasan.jumlah, dari: facts.hadir } : null,
    };
    const belum = lengkap ? belumDikirim(lengkap) : null;
    const sampai = lanjutSampai(sesi, now);
    const boleh = sesi.kendali === true;
    // Resuming ends a running session the two of them cannot share the lab with: that is asked first.
    const tergusur =
        caraLanjut(
            {
                id: sesi.id,
                jenis: sesi.jenis ?? "reguler",
                modul: sesi.modul,
                kelompokDari: sesi.kelompokDari ?? 0,
                jumlahKelompok: sesi.jumlahKelompok ?? 0,
            },
            berjalan,
        ) === "akhiri"
            ? berjalan
            : [];

    async function lanjutkan() {
        setBusy(true);
        const x = await postJson<{ ok: boolean; kode?: string }>("/api/session/lanjutkan", {
            sesiId: sesi.id,
        }).catch((e) => ({ ok: false, kode: e instanceof HttpError ? e.kode : undefined }));
        setBusy(false);
        setTanya(false);
        if (!x.ok) return window.Toast?.show(pesan(t, x.kode), "danger");
        if (sampai) window.Toast?.show(a.resumed(jamMenit(new Date(sampai.pada)), sampai.menit), "ok");
        on.onResumed();
    }
    async function kembalikan(nomor: number) {
        setBusy(true);
        const x = await kirimSeelabs({
            aksi: "akun",
            sesiId: sesi.id,
            kelompok: nomor,
            akun: null,
        }).catch((e) => ({ ok: false, kode: e instanceof HttpError ? e.kode : undefined }));
        setBusy(false);
        if (!x.ok) return window.Toast?.show(pesan(t, x.kode), "danger");
        setKembali(a.given(jamMenit(new Date(jamServer()))));
        on.onChanged();
    }
    const jalankan = (x: AksiSelesai) =>
        x.k === "nilai" ? on.onOpen(x.g) : x.k === "akun" ? void kembalikan(x.nomor) : on.onNext();
    const label = (x: AksiSelesai) =>
        x.k === "nilai" ? a.open(kelompokLabel(x.nomor, lang)) : x.k === "akun" ? a.giveBack : a.next;
    const tutup = (f: () => void) => () => (setMore(false), f());

    return (
        <div className="v2" style={{ "--mod-hue": `var(--mod-${sesi.modul})` } as CSSProperties}>
            {(oleh || sesi.akhir?.cara === "waktu") && (
                <div className="band" role="status">
                    <div className="wrap band__in">
                        <StopCircleIcon aria-hidden="true" />
                        <p>
                            <b>{oleh ? a.by(oleh, jam) : a.time(jam)}</b>{" "}
                            <span>{a.stopped + (pegang && !tot && facts && !facts.lewat ? ` ${a.still}` : "")}</span>
                        </p>
                    </div>
                </div>
            )}
            <section className="hero" aria-label={a.aria}>
                <div className="wrap grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-12 gap-y-5 pt-6 pb-5 max-desktop:gap-x-8 max-desktop:grid-cols-2 max-tablet:gap-x-4 max-tablet:pt-4">
                    <div className="hero__id">
                        <p className="hero__state hero__state--done">
                            <i />
                            {a.state}
                        </p>
                        <h1>
                            {modulLabel(sesi.modul, lang)} · {t.modulNama(sesi.modul)}
                        </h1>
                        <p className="hero__meta">
                            {t.kelas[sesi.kelas ?? "reguler"]} · {hariTanggal(sesi.tanggal, lang)} ·{" "}
                            {sesi.slot ? t.slot(sesi.slot) : sesi.mulai}
                        </p>
                    </div>
                    <div className="hero__done">
                        <p className="hero__done-t">
                            {a.ended(jam)}{" "}
                            {belum && (belum.length ? <b>{a.unsent(sebutKelompok(belum, lang))}</b> : a.allSent)}
                        </p>
                        {!!belum?.length && !tot && (
                            <p className="small">{facts!.lewat ? a.past(hariTanggal(sesi.tanggal, lang)) : a.due}</p>
                        )}
                        {boleh &&
                            (sampai ? (
                                <button
                                    type="button"
                                    className="btn"
                                    disabled={busy}
                                    onClick={() => (tergusur.length ? setTanya(true) : void lanjutkan())}
                                >
                                    <ClockCounterClockwiseIcon aria-hidden="true" />
                                    {a.resume}
                                </button>
                            ) : (
                                <p className="small">{a.tooLate}</p>
                            ))}
                    </div>
                    {!lengkap ? (
                        <span className="skeleton wrapup" style={{ height: 112 }} aria-busy="true" />
                    ) : (
                        <ol className="wrapup" aria-label={a.steps}>
                            {langkahSelesai(lengkap, lang).map((x, i) => (
                                <li
                                    key={x.id}
                                    data-st={x.st || undefined}
                                    aria-current={x.st === "now" ? "step" : undefined}
                                >
                                    <span className="wrapup__n">
                                        {x.st === "done" ? <CheckIcon weight="bold" aria-hidden="true" /> : i + 1}
                                    </span>
                                    <b>{a.step[x.id]}</b>
                                    {x.text && <span className="small">{x.text}</span>}
                                    {x.aksi && (
                                        <button
                                            type="button"
                                            className={`btn btn--small${x.st === "now" ? " btn--primary" : ""}`}
                                            disabled={busy && x.aksi.k === "akun"}
                                            onClick={() => jalankan(x.aksi!)}
                                        >
                                            {label(x.aksi)}
                                        </button>
                                    )}
                                    {x.id === "seelabs" && kembali && (
                                        <span className="small fixline" role="status">
                                            {kembali}
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ol>
                    )}
                    <div className="hero__acts">
                        <button type="button" className="btn" onClick={on.onServer}>
                            <HardDrivesIcon aria-hidden="true" />
                            {t.server}
                        </button>
                        <button type="button" className="btn" onClick={on.onHelp}>
                            <WarningIcon aria-hidden="true" />
                            {r.help}
                        </button>
                        <RadixPopover.Root open={more} onOpenChange={setMore}>
                            <RadixPopover.Trigger asChild>
                                <button type="button" className="btn">
                                    <DotsThreeIcon aria-hidden="true" />
                                    {r.more}
                                </button>
                            </RadixPopover.Trigger>
                            <RadixPopover.Portal>
                                <RadixPopover.Content
                                    className="v2"
                                    sideOffset={6}
                                    collisionPadding={{ top: 72, right: 8, bottom: 80, left: 8 }}
                                    align="end"
                                >
                                    <div className="more" role="dialog" aria-label={r.more}>
                                        <div className="more__list">
                                            <MoreRow
                                                icon={<CalendarPlusIcon />}
                                                title={a.next}
                                                sub={a.nextSub}
                                                onClick={tutup(on.onNext)}
                                            />
                                            {!tot && (
                                                <MoreRow
                                                    icon={<UserCheckIcon />}
                                                    title={a.see}
                                                    sub={a.seeSub}
                                                    onClick={tutup(on.onSeelabs)}
                                                />
                                            )}
                                            <MoreRow
                                                icon={<FileTextIcon />}
                                                title={a.report}
                                                sub={a.reportSub}
                                                href={href(lang, `/reports?sesi=${sesi.id}`)}
                                                onClick={() => setMore(false)}
                                            />
                                        </div>
                                    </div>
                                </RadixPopover.Content>
                            </RadixPopover.Portal>
                        </RadixPopover.Root>
                        <span className="hero__sep" aria-hidden="true" />
                        <button type="button" className="btn" onClick={on.onHome}>
                            <ArrowLeftIcon aria-hidden="true" />
                            {a.home}
                        </button>
                    </div>
                </div>
            </section>
            <Dialog
                open={tanya}
                onClose={() => setTanya(false)}
                title={a.resumeAsk}
                lang={lang}
                actions={
                    <>
                        <button type="button" className="btn" onClick={() => setTanya(false)}>
                            {a.cancel}
                        </button>
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={busy}
                            onClick={() => void lanjutkan()}
                        >
                            {a.resume}
                        </button>
                    </>
                }
            >
                <p>{a.resumeEnds(tergusur.map((s) => `${modulLabel(s.modul, lang)} · ${s.mulai}`).join(", "))}</p>
            </Dialog>
        </div>
    );
}
