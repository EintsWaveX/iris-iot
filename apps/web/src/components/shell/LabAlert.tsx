/**
 * Alerts on every Asisten page (2026-10-05), from /api/session/waspada:
 *
 * - the PC stops sending heartbeats while a session that needs it runs
 *   (every Asisten sees this one);
 * - a burst of server errors (AMBANG_GALAT in api/_lib/galat.ts), for
 *   those with the Server right, who can act on it;
 * - Panggil DEV (2026-10-10): a call from the lab, for the DEVs, with
 *   Saya Datang; and, for the caller, who is on the way.
 *
 * Checked every 30 s while a session runs, every 2 min otherwise. When the
 * tab is in the background and the browser allows it, a system
 * notification goes out too; the banner offers to turn those on.
 */
import RailRow from "../v2/shell/RailRow";
import { useEffect, useRef, useState } from "react";
import { ChatCircleTextIcon, PersonSimpleRunIcon, PlugsIcon, WarningIcon, XIcon } from "@phosphor-icons/react";
import { dict, getJson, href, postJson, type Me } from "../../lib/app";
import { laluLabel, modulLabel } from "../../lib/labels";
import { usePoll } from "../../lib/hooks";
import { useBatas } from "../../lib/siaran";
import type { Lang } from "../../lib/kelas";

interface Waspada {
    ok: boolean;
    galat: {
        jumlah: number;
        menit: number;
        ambang: number;
        terakhir: { id: number; pada: string; pesan: string } | null;
    };
    pc: {
        luring: boolean;
        umurDetik: number | null;
        luringPada?: string | null;
        serverId?: number | null;
    } | null;
    sesi: { id: number; modul: number } | null;
    panggilan?: {
        bisaJawab: boolean;
        untukku: Panggilan[];
        milikku: Panggilan | null;
    };
}

interface Panggilan {
    id: number;
    pada: string;
    oleh: { nim: string; nama: string; kode: string | null };
    catatan: string;
    sesi: { id: number; modul: number } | null;
    datang: { nama: string; kode: string | null; pada: string } | null;
}

const T = dict({
    id: {
        pcH: "PC Server tidak mengirim detak",
        pcP: (m: string) => `Sesi sedang berjalan, tapi PC Server diam sejak ${m}. Cek daya dan Wi-Fi PC Server.`,
        pcNever: "belum pernah",
        pcGo: "Buka Server",
        errH: (n: number, m: number) => `${n} galat server dalam ${m} menit terakhir`,
        errGo: "Lihat Galat",
        notif: "Beri Tahu Saya",
        hide: "Sembunyikan",
        nPc: "IRIS: PC Server tidak mengirim detak",
        nErr: "IRIS: galat server bertambah",
        callH: (who: string, m: string) => `${who} memanggil DEV${m ? ` dari sesi ${m}` : ""}`,
        callMore: (n: number) => `dan ${n} panggilan lain`,
        callGo: "Saya Datang",
        callOpen: "Buka Konsol",
        callTaken: "Tercatat. Yang memanggil melihat kamu sedang menuju lab.",
        comingH: (who: string) => `${who} sedang menuju lab`,
        comingP: "Panggilan DEV-mu dijawab.",
        nCall: "IRIS: ada yang memanggil DEV",
        fail: "Tidak bisa sekarang. Coba lagi.",
    },
    en: {
        pcH: "The PC Server stopped sending heartbeats",
        pcP: (m: string) =>
            `A session is running, but the PC Server has been silent since ${m}. Check its power and Wi-Fi.`,
        pcNever: "never",
        pcGo: "Open Server",
        errH: (n: number, m: number) => `${n} server errors in the last ${m} minutes`,
        errGo: "See Errors",
        notif: "Notify Me",
        hide: "Hide",
        nPc: "IRIS: the PC Server stopped sending heartbeats",
        nErr: "IRIS: server errors are piling up",
        callH: (who: string, m: string) => `${who} is calling the DEVs${m ? ` from a ${m} session` : ""}`,
        callMore: (n: number) => `and ${n} more ${n === 1 ? "call" : "calls"}`,
        callGo: "I'm Coming",
        callOpen: "Open the Console",
        callTaken: "Noted. The caller sees you're on the way.",
        comingH: (who: string) => `${who} is on the way to the lab`,
        comingP: "Your call to the DEVs was answered.",
        nCall: "IRIS: someone is calling the DEVs",
        fail: "Not possible right now. Try again.",
    },
});

const KUNCI_SEMBUNYI = "iris-galat-disembunyikan";

const KUNCI_PC = "iris-pc-disembunyikan";

function simpanan(kunci: string): string | null {
    try {
        return localStorage.getItem(kunci);
    } catch {
        return null;
    }
}
function simpan(kunci: string, isi: string) {
    try {
        localStorage.setItem(kunci, isi);
    } catch {
        /* hidden for this page only */
    }
}

function beriTahu(judul: string, isi: string, tag: string) {
    try {
        if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
        if (!document.hidden) return;
        new Notification(judul, { body: isi, tag, icon: "/favicon.svg" });
    } catch {
        /* some browsers only allow notifications from a service worker */
    }
}

export default function LabAlert({ lang, me, sesiBerjalan }: { lang: Lang; me: Me; sesiBerjalan: boolean }) {
    const t = T[lang];
    const bisaServer = me.hak?.server === true;
    const poll = usePoll(() => getJson<Waspada>("/api/session/waspada"), sesiBerjalan ? 60_000 : 120_000, true, [
        "sesi",
        "server",
    ]);
    const w = poll.data;
    // A PC that stops beating writes nothing: the banner comes up on time.
    useBatas(w?.ok && w.pc && !w.pc.luring ? w.pc.luringPada : null, ["server"]);
    const [tutupDatang, setTutupDatang] = useState(0);
    const [sembunyi, setSembunyi] = useState(0);
    const [izin, setIzin] = useState<NotificationPermission | "none">("none");
    useEffect(() => {
        setSembunyi(Number(simpanan(KUNCI_SEMBUNYI)) || 0);
        setIzin(typeof Notification === "undefined" ? "none" : Notification.permission);
    }, []);

    // The Server pages show the PC's state themselves; the banner would repeat it.
    const diServer = typeof location !== "undefined" && /\/servers\/?$/.test(location.pathname);
    const pcDiam = !!w?.ok && !!w.pc?.luring;
    // Hidden until the PC beats again; the next silence shows.
    const [pcTutup, setPcTutup] = useState(false);
    useEffect(() => {
        if (!w?.ok) return;
        if (pcDiam) setPcTutup(simpanan(KUNCI_PC) === "1");
        else simpan(KUNCI_PC, "0");
    }, [w?.ok, pcDiam]);
    const pcLuring = pcDiam && !pcTutup && !diServer;
    const g = w?.ok ? w.galat : null;
    const lonjakan = bisaServer && !!g && g.jumlah >= g.ambang && !!g.terakhir && g.terakhir.id > sembunyi;

    // A system notification once per new problem, while the tab is hidden.
    const sudah = useRef({ pc: false, galat: 0 });
    useEffect(() => {
        if (pcLuring && !sudah.current.pc) beriTahu(t.nPc, t.pcH, "iris-pc");
        sudah.current.pc = pcLuring;
    }, [pcLuring]);
    useEffect(() => {
        if (lonjakan && g?.terakhir && g.terakhir.id > sudah.current.galat) {
            beriTahu(t.nErr, g.terakhir.pesan, "iris-galat");
            sudah.current.galat = g.terakhir.id;
        }
    }, [lonjakan, g?.terakhir?.id]);

    const panggil = w?.ok ? (w.panggilan?.untukku ?? []) : [];
    const call = panggil[0] ?? null;
    const mine = w?.ok ? (w.panggilan?.milikku ?? null) : null;
    const datang = mine?.datang && mine.id !== tutupDatang ? mine : null;
    const sudahCall = useRef(0);
    useEffect(() => {
        if (call && call.id > sudahCall.current) {
            beriTahu(t.nCall, `${call.oleh.nama}${call.catatan ? `: ${call.catatan}` : ""}`, "iris-panggil");
            sudahCall.current = call.id;
        }
    }, [call?.id]);

    async function jawab(id: number) {
        const r = await postJson<{ ok: boolean }>("/api/session/panggil", { aksi: "datang", id }).catch(() => ({
            ok: false,
        }));
        window.Toast?.show(r.ok ? t.callTaken : t.fail, r.ok ? "ok" : "danger");
        poll.refresh();
    }

    if (!pcLuring && !lonjakan && !call && !datang) return null;

    const tombolIzin =
        izin === "default" ? (
            <button
                type="button"
                className="btn btn--small"
                onClick={() =>
                    void Notification.requestPermission()
                        .then(setIzin)
                        .catch(() => {})
                }
            >
                {t.notif}
            </button>
        ) : null;

    const umur = w?.pc?.umurDetik;
    const siapa = (o: { nama: string; kode: string | null }) => (o.kode ? `${o.nama} (${o.kode})` : o.nama);
    return (
        <>
            {call && (
                <RailRow
                    role="alert"
                    icon={<ChatCircleTextIcon size={20} aria-hidden="true" />}
                    title={t.callH(siapa(call.oleh), call.sesi ? modulLabel(call.sesi.modul, lang) : "")}
                    text={`${call.catatan ?? ""}${panggil.length > 1 ? `${call.catatan ? " · " : ""}${t.callMore(panggil.length - 1)}` : ""}`}
                >
                    {tombolIzin}
                    <a className="btn btn--small" href={href(lang, "/session")}>
                        {t.callOpen}
                    </a>
                    <button type="button" className="btn btn--small btn--primary" onClick={() => void jawab(call.id)}>
                        {t.callGo}
                    </button>
                </RailRow>
            )}
            {datang?.datang && (
                <RailRow
                    tone="ok"
                    icon={<PersonSimpleRunIcon size={20} aria-hidden="true" />}
                    title={t.comingH(siapa(datang.datang))}
                    text={t.comingP}
                >
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label={t.hide}
                        onClick={() => setTutupDatang(datang.id)}
                    >
                        <XIcon size={16} aria-hidden="true" />
                    </button>
                </RailRow>
            )}
            {pcLuring && (
                <RailRow
                    tone="danger"
                    role="alert"
                    icon={<PlugsIcon size={20} aria-hidden="true" />}
                    title={t.pcH}
                    text={t.pcP(umur == null ? t.pcNever : laluLabel(umur, lang))}
                >
                    {!call && tombolIzin}
                    <a
                        className="btn btn--small"
                        href={
                            w?.pc?.serverId
                                ? `${href(lang, "/servers")}?id=${w.pc.serverId}#siap`
                                : href(lang, "/servers")
                        }
                    >
                        {t.pcGo}
                    </a>
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label={t.hide}
                        onClick={() => (setPcTutup(true), simpan(KUNCI_PC, "1"))}
                    >
                        <XIcon size={16} aria-hidden="true" />
                    </button>
                </RailRow>
            )}
            {lonjakan && g && (
                <RailRow
                    icon={<WarningIcon size={20} aria-hidden="true" />}
                    title={t.errH(g.jumlah, g.menit)}
                    text={g.terakhir?.pesan}
                >
                    {!pcLuring && !call && tombolIzin}
                    {me.hak?.audit === true && (
                        <a className="btn btn--small" href={`${href(lang, "/reports")}?audit=galat#audit`}>
                            {t.errGo}
                        </a>
                    )}
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label={t.hide}
                        onClick={() => {
                            const id = g.terakhir?.id ?? 0;
                            setSembunyi(id);
                            simpan(KUNCI_SEMBUNYI, String(id));
                        }}
                    >
                        <XIcon size={16} aria-hidden="true" />
                    </button>
                </RailRow>
            )}
        </>
    );
}
