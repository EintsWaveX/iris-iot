/** The open PC console: its screen or terminal, the bar above it, writing together, and ending it. */
import { useEffect, useRef, useState } from "react";
import {
    CircleNotchIcon,
    ClockCountdownIcon,
    EyeIcon,
    HandIcon,
    PaperPlaneTiltIcon,
    PowerIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import Badge from "../../ui/Badge";
import Confirm from "../../ui/Confirm";
import Dialog, { DialogActions } from "../../ui/Dialog";
import Field from "../../ui/Field";
import { useTick } from "../../../lib/app";
import type { Lang } from "../../../lib/language";
import { DIAM_MENIT } from "../../../lib/pc/pc-console";
import Layar, { type LayarApi } from "./Layar";
import { useFullscreenEl } from "../../ui/fullscreen";
import Terminal, { type TermApi } from "./Terminal";
import { aksiKonsol, useSambung, type KonsolData, type KonsolRow, type Ruang } from "./data";
import { pesanK, type KStrings } from "./strings";
import { ALASAN_MIN, Status } from "./parts";

/** A question that needs a few words first: ask, reject, cut off. */
export function TulisDialog({
    t,
    lang,
    title,
    sub,
    label,
    yes,
    danger,
    busy,
    onYes,
    onClose,
}: {
    t: KStrings;
    lang: Lang;
    title: string;
    sub: string;
    label: string;
    yes: string;
    danger: boolean;
    busy: boolean;
    onYes: (teks: string) => void;
    onClose: () => void;
}) {
    const [teks, setTeks] = useState("");
    return (
        <Dialog
            open
            onClose={onClose}
            title={title}
            sub={sub}
            lang={lang}
            actions={
                <DialogActions
                    no={t.cancel}
                    onNo={onClose}
                    yes={
                        <>
                            {danger ? <PowerIcon aria-hidden="true" /> : <PaperPlaneTiltIcon aria-hidden="true" />}
                            {yes}
                        </>
                    }
                    onYes={() => onYes(teks.trim())}
                    busy={busy}
                    disabled={teks.trim().length < ALASAN_MIN}
                    danger={danger}
                />
            }
        >
            <Field label={label} hint={t.min5}>
                <textarea rows={3} maxLength={500} value={teks} onChange={(e) => setTeks(e.target.value)} />
            </Field>
        </Dialog>
    );
}

/* --------------------------------------------------------------- open */

export function EndButton({ t, lang, row, refresh }: { t: KStrings; lang: Lang; row: KonsolRow; refresh: () => void }) {
    const [ask, setAsk] = useState(false);
    const [busy, setBusy] = useState(false);
    return (
        <>
            <button type="button" className="btn btn--danger" onClick={() => setAsk(true)}>
                <PowerIcon aria-hidden="true" />
                {t.end}
            </button>
            {ask && (
                <Confirm
                    title={t.endTitle}
                    body={t.endBody}
                    no={t.cancel}
                    yes={t.end}
                    danger
                    busy={busy}
                    lang={lang}
                    onNo={() => setAsk(false)}
                    onYes={async () => {
                        setBusy(true);
                        const r = await aksiKonsol("konsol_putus", { id: row.id, alasan: "diakhiri" });
                        setBusy(false);
                        setAsk(false);
                        if (!r.ok) window.Toast?.show(pesanK(t, r.kode), "danger");
                        refresh();
                    }}
                />
            )}
        </>
    );
}

export function Open({
    t,
    lang,
    row,
    pemilik,
    serverNama,
    refresh,
    keberatan,
}: {
    t: KStrings;
    lang: Lang;
    row: KonsolRow;
    /** I asked for this console (else I joined it). */
    pemilik: boolean;
    serverNama: string;
    refresh: () => void;
    keberatan: NonNullable<KonsolData["keberatan"]>;
}) {
    const now = useTick(1_000);
    const term = useRef<TermApi | null>(null);
    const layar = useRef<LayarApi | null>(null);
    const pane = useRef<HTMLDivElement | null>(null);
    const terakhir = useRef(Date.now());
    // Output that arrives before xterm.js has loaded waits here.
    const tunda = useRef<ArrayBuffer[]>([]);
    // RFB bytes that arrive after a ready frame but before noVNC has mounted
    // wait here. Every ready frame empties it first: what came before belongs
    // to an earlier x11vnc connection.
    const tundaLayar = useRef<ArrayBuffer[]>([]);
    const [sandi, setSandi] = useState<string | undefined>();
    const [protokol, setProtokol] = useState<"rfb" | "guac">("rfb");
    const [sesiLayar, setSesiLayar] = useState(0);
    const [kendaliLayar, setKendaliLayar] = useState(false);
    // A short note shown inside the pane, so it is seen in full screen too.
    const [kabar, setKabar] = useState<{ teks: string; sampai: number } | null>(null);
    const terminal = row.target === "terminal";
    const ketik = () => (terakhir.current = Date.now());
    const umumkan = (teks: string, tone: "ok" | "warn" = "ok") => {
        setKabar({ teks, sampai: Date.now() + 4_000 });
        if (!document.fullscreenElement) window.Toast?.show(teks, tone);
    };

    const { keadaan, sambung, kirim, ws, ruang, kontrol } = useSambung({
        id: row.id,
        onData: (d) => {
            if (!terminal) {
                if (layar.current) layar.current.terima(d);
                else tundaLayar.current.push(d);
            } else if (term.current) term.current.tulis(d);
            else tunda.current.push(d);
        },
        onSiap: (o) => {
            ketik();
            if (terminal) {
                term.current?.ukur();
                term.current?.fokus();
            } else {
                // A new x11vnc or guacd connection: its bytes wait for the new
                // viewer, never for the one being replaced.
                layar.current = null;
                tundaLayar.current = [];
                setProtokol(o.protokol === "guac" ? "guac" : "rfb");
                setSesiLayar((n) => n + 1);
                setSandi(typeof o.sandi === "string" ? o.sandi : undefined);
                setKendaliLayar(o.kendali === true);
            }
        },
        onTutup: (why) => {
            // The relay closed the room (idle, the cap, cut off). The owner closes
            // the row now rather than wait for the PC's report; the others only
            // read it again.
            if (pemilik) void aksiKonsol("konsol_putus", { id: row.id, alasan: why || "diam" }).then(refresh);
            else refresh();
        },
        onDitolak: () => umumkan(t.ctlDeclined, "warn"),
    });

    const pegang = !!ruang && ruang.pengendali === ruang.aku;
    const namaDari = (id: number | null) => ruang?.orang.find((o) => o.id === id)?.nama ?? "";
    const nimDari = (id: number | null) => ruang?.orang.find((o) => o.id === id)?.nim ?? "";

    // Control moved: say so, and the new controller's terminal sends its size.
    const pengendaliLama = useRef<number | null | undefined>(undefined);
    useEffect(() => {
        if (!ruang) return;
        const lama = pengendaliLama.current;
        pengendaliLama.current = ruang.pengendali;
        if (lama === undefined || lama === ruang.pengendali) return;
        if (pegang) {
            umumkan(t.ctlYours);
            if (terminal) {
                term.current?.ukur();
                term.current?.fokus();
            }
        } else if (ruang.pengendali !== null) umumkan(t.ctlMoved(namaDari(ruang.pengendali)));
    }, [ruang?.pengendali]);

    useEffect(() => {
        if (!kabar) return;
        const h = setTimeout(() => setKabar(null), Math.max(0, kabar.sampai - Date.now()));
        return () => clearTimeout(h);
    }, [kabar]);

    const sayaMinta = !!ruang && ruang.minta.includes(ruang.aku);
    const peminta = pegang && ruang ? (ruang.minta[0] ?? null) : null;

    function beri(id: number) {
        kontrol(`beri:${id}`);
        const ke = nimDari(id);
        if (ke) void aksiKonsol("konsol_kendali", { id: row.id, ke });
    }

    // Idle: a warning at 9 minutes without input, closed at 10. Only the one
    // in control is timed; the others are only watching.
    const diam = (now - terakhir.current) / 1000;
    const batas = DIAM_MENIT * 60;
    const peringatan = keadaan.k === "siap" && pegang && diam >= batas - 60;
    const tutupDiam = useRef(false);
    useEffect(() => {
        if (!pegang) terakhir.current = Date.now();
    }, [pegang]);
    useEffect(() => {
        if (keadaan.k === "siap" && pegang && diam >= batas && !tutupDiam.current) {
            tutupDiam.current = true;
            void aksiKonsol("konsol_putus", { id: row.id, alasan: "diam" }).then(refresh);
        }
    }, [diam, batas, keadaan.k, pegang, row.id, refresh]);

    // The pane's full screen button toggles (Inside full screen
    // it did nothing, so only the Esc key got out). While full screen and in
    // control, the keyboard is locked to the page where the browser allows
    // it, so Esc and Alt+Tab reach the PC; holding Esc still leaves.
    const fsEl = useFullscreenEl();
    const full = !!fsEl && fsEl === pane.current;
    const penuh = () => {
        if (document.fullscreenElement) void document.exitFullscreen?.();
        else void pane.current?.requestFullscreen?.();
    };
    useEffect(() => {
        const kb = (navigator as Navigator & { keyboard?: { lock?: () => Promise<void>; unlock?: () => void } })
            .keyboard;
        if (!full || !pegang || !kb?.lock) return;
        kb.lock().catch(() => {});
        return () => kb.unlock?.();
    }, [full, pegang]);

    // The status layer (connecting, dropped) starts under the pane's toolbar,
    // so the screen and control badges and the full screen button stay
    // readable and clickable while it shows.
    useEffect(() => {
        const el = pane.current;
        const box = el?.querySelector<HTMLElement>(".vnc__frame, .term__xterm");
        if (!el || !box) return;
        const ukur = () =>
            el.style.setProperty(
                "--pk-bar",
                `${Math.max(0, box.getBoundingClientRect().top - el.getBoundingClientRect().top)}px`,
            );
        ukur();
        const ro = new ResizeObserver(ukur);
        ro.observe(el);
        return () => ro.disconnect();
    }, [terminal, full]);

    const overlay = (() => {
        if (keadaan.k === "siap") return null;
        if (keadaan.k === "tiket")
            return (
                <Status
                    icon={<CircleNotchIcon className="animate-spin motion-reduce:animate-none" />}
                    text={t.connTicket}
                />
            );
        if (keadaan.k === "pc") {
            const lambat = now - keadaan.sejak > 45_000;
            return (
                <Status
                    icon={<CircleNotchIcon className="animate-spin motion-reduce:animate-none" />}
                    text={lambat ? t.connSlow : t.connPc}
                    action={
                        lambat ? (
                            <button type="button" className="btn btn--small" onClick={() => void sambung(true)}>
                                {t.callPc}
                            </button>
                        ) : null
                    }
                />
            );
        }
        if (keadaan.k === "galat") {
            return (
                <Status
                    icon={<WarningIcon />}
                    text={t.galat[keadaan.kode] ?? (t.codes[keadaan.kode] || t.galatLain)}
                    action={
                        <button type="button" className="btn btn--small" onClick={() => void sambung(false)}>
                            {t.reconnect}
                        </button>
                    }
                />
            );
        }
        return (
            <Status
                icon={<WarningIcon />}
                text={keadaan.kode === 4000 ? t.replaced : t.lost}
                action={
                    <button
                        type="button"
                        className="btn btn--small"
                        onClick={() => void sambung(keadaan.kode === 4001)}
                    >
                        {keadaan.kode === 4001 ? t.callPc : t.reconnect}
                    </button>
                }
            />
        );
    })();

    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            {keberatan.length > 0 && (
                <section className="kpc-notes">
                    <h3>{t.notes}</h3>
                    {keberatan.map((k) => (
                        <p key={`${k.olehNama}-${k.pada}`}>
                            <b>{k.olehNama}</b> {k.jenis === "oke" ? t.nOke : k.jenis === "tanya" ? t.nTanya : t.nTolak}
                            {k.teks ? `: ${k.teks}` : ""}
                        </p>
                    ))}
                </section>
            )}
            {ruang && (
                <RuangBar
                    t={t}
                    ruang={ruang}
                    pegang={pegang}
                    sayaMinta={sayaMinta}
                    onMinta={() => {
                        kontrol("minta");
                        umumkan(t.askedControl);
                    }}
                    onBatal={() => kontrol("batal")}
                />
            )}
            {peringatan && (
                <div className="gbanner gbanner--warn kpc-idle" role="alert">
                    <ClockCountdownIcon aria-hidden="true" />
                    <span>{t.idle(Math.max(0, Math.ceil(batas - diam)))}</span>
                    <button
                        type="button"
                        className="btn btn--small"
                        onClick={() => {
                            ketik();
                            kirim(JSON.stringify({ t: "hidup" }));
                            window.Toast?.show(t.kept, "ok");
                        }}
                    >
                        {t.stillHere}
                    </button>
                    <i style={{ width: `${(Math.max(0, batas - diam) / 60) * 100}%` }} />
                </div>
            )}
            <div className="pkpane" ref={pane}>
                {terminal ? (
                    <Terminal
                        t={t}
                        host={serverNama}
                        kirim={kirim}
                        onKetik={ketik}
                        apiRef={term}
                        bisaKetik={pegang}
                        onFull={penuh}
                        full={full}
                        onSiap={() => {
                            for (const d of tunda.current.splice(0)) term.current?.tulis(d);
                            term.current?.ukur();
                        }}
                    />
                ) : (
                    <Layar
                        t={t}
                        lang={lang}
                        target={row.target}
                        ws={keadaan.k === "siap" ? ws.current : null}
                        protokol={protokol}
                        sesi={sesiLayar}
                        sandi={sandi}
                        kendali={kendaliLayar && pegang}
                        kirim={kirim}
                        onGerak={ketik}
                        onFull={penuh}
                        full={full}
                        onKabar={(teks) => umumkan(teks)}
                        apiRef={layar}
                        tunda={tundaLayar}
                    />
                )}
                {overlay && <div className="pkpane__over">{overlay}</div>}
                {peminta !== null && (
                    <div className="pkctl" role="alertdialog" aria-label={t.ctlReq(namaDari(peminta))}>
                        <b>{t.ctlReq(namaDari(peminta))}</b>
                        <span className="small">{t.ctlReqBody}</span>
                        <span className="acts pkctl__act">
                            <button
                                type="button"
                                className="btn btn--small"
                                onClick={() => kontrol(`tolak:${peminta}`)}
                            >
                                {t.keep}
                            </button>
                            <button type="button" className="btn btn--small btn--primary" onClick={() => beri(peminta)}>
                                {t.give}
                            </button>
                        </span>
                    </div>
                )}
                {kabar && (
                    <div className="pkkabar" role="status">
                        {kabar.teks}
                    </div>
                )}
            </div>
        </div>
    );
}

/** Who is in the console, who controls it, and Ask for Control. */
function RuangBar({
    t,
    ruang,
    pegang,
    sayaMinta,
    onMinta,
    onBatal,
}: {
    t: KStrings;
    ruang: Ruang;
    pegang: boolean;
    sayaMinta: boolean;
    onMinta: () => void;
    onBatal: () => void;
}) {
    return (
        <div className="kpc-room">
            <b>{t.people}</b>
            <ul>
                {ruang.orang.map((o) => {
                    const kendali = o.id === ruang.pengendali;
                    return (
                        <li key={o.id}>
                            <Badge tone={kendali ? "ok" : "muted"}>
                                {kendali ? <HandIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
                                {o.nama}
                                {o.id === ruang.aku ? ` (${t.you})` : ""}
                                {o.pemilik ? ` · ${t.owner}` : ""}
                                {kendali ? ` · ${t.controls}` : <span className="sr">{t.watching}</span>}
                            </Badge>
                        </li>
                    );
                })}
                {!ruang.pc && (
                    <li>
                        <Badge tone="warn">{t.waitingPc}</Badge>
                    </li>
                )}
            </ul>
            {!pegang && (
                <button type="button" className="btn btn--small" onClick={sayaMinta ? onBatal : onMinta}>
                    {sayaMinta ? t.cancelAsk : t.askControl}
                </button>
            )}
        </div>
    );
}
