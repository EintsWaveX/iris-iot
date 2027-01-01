/**
 * The PC's services, its hotspot switch and its commands: the Server page and the Konsol's Server sheet share them.
 * A command waits for the PC's next heartbeat, so a control shows what is on its way and never pretends it happened.
 */
import { useEffect, useState } from "react";
import { ArrowClockwiseIcon, FileTextIcon, PlayIcon, StopIcon } from "@phosphor-icons/react";
import Badge from "../v2/Badge";
import Confirm from "../v2/Confirm";
import { useMe } from "../../lib/app";
import type { Lang } from "../../lib/kelas";
import { catatanBatal, hotspotMenyala, urutkanLayanan } from "../../lib/server-shared";
import type { Perintah } from "../console/types";
import { BERJALAN, kirim, sedangBerjalan, svcTone, terakhirDari, TONE_BADGE, waktuPendek, type Detail } from "./data";
import { OutputDialog } from "./LogDialogs";
import { S, type SStrings } from "./strings";
import { Paged } from "../ui/Pager";

interface Props {
    lang: Lang;
    data: Pick<Detail, "denyutTerakhir" | "perintah" | "terakhir"> & {
        server: { id: number; nama: string };
    };
    refresh: () => void;
}

/** The API records a cancelled command as "gagal" with a note (the status enum has no value for it); it reads as cancelled. */
export function statusTampil(p: Pick<Perintah, "status" | "keluaran">): string {
    return p.status === "gagal" && catatanBatal(p.keluaran) ? "batal" : p.status;
}

export function labelPerintah(t: SStrings, p: Perintah): string {
    const { layanan, modul } = p.argumen ?? {};
    return [t.aksi[p.aksi] ?? p.aksi, layanan && (t.svc[layanan] ?? layanan), modul && t.readyMod(modul)]
        .filter(Boolean)
        .join(" · ");
}

export function StatusBadge({ t, p }: { t: SStrings; p: Perintah }) {
    const st = statusTampil(p);
    return (
        <Badge tone={st === "selesai" ? "ok" : st === "gagal" ? "danger" : BERJALAN(p) ? "warn" : "muted"}>
            {t.status[st] ?? st}
        </Badge>
    );
}

/** The services in module order; `diam`: from a silent PC, so its last word on each, never as "running now". Starting a stopped one is anyone's; restart and stop need the Server right, a log the full one. */
export function ServiceList({ lang, data, refresh, diam }: Props & { diam?: boolean }) {
    const t = S[lang];
    const hak = useMe()?.hak;
    const id = data.server.id;
    const [henti, setHenti] = useState<string | null>(null);
    const [log, setLog] = useState<string | null>(null);
    const hb = data.denyutTerakhir;
    const rows = urutkanLayanan(
        hb?.layanan && Object.keys(hb.layanan).length ? hb.layanan : { "modul2-ws": "", mosquitto: "", modul4: "" },
    );
    const kerja = (aksi: string, layanan: string, kata?: string) =>
        void kirim(id, aksi, { layanan }, lang, kata).then(refresh);
    const mintaLog = (layanan: string) => void kirim(id, "diag.log", { layanan }, lang, false).then(refresh);

    return (
        <>
            <ul className="rows ops10">
                {rows.map(([k, st]) => {
                    const jalan = data.perintah.find(
                        (p) => p.aksi.startsWith("layanan.") && p.argumen?.layanan === k && BERJALAN(p),
                    );
                    const nama = t.svc[k] ?? k;
                    const aktif = svcTone(st) === "ok";
                    return (
                        <li key={k}>
                            <span>
                                <b>{nama}</b>
                                <span className="small mono">{t.unit[k] ?? k}</span>
                            </span>
                            {jalan ? (
                                <StatusBadge t={t} p={jalan} />
                            ) : (
                                <Badge tone={st && !diam ? TONE_BADGE[svcTone(st)] : "muted"}>
                                    {st ? t.st[svcTone(st)] : t.unknown}
                                </Badge>
                            )}
                            <span className="flex items-center justify-end gap-1 tablet:min-w-28 max-tablet:col-span-2 max-tablet:justify-start empty:hidden">
                                {aktif && hak?.server && (
                                    <button
                                        type="button"
                                        className="btn btn--small"
                                        disabled={!!jalan}
                                        onClick={() => kerja("layanan.mulai_ulang", k, t.restartSent(nama))}
                                    >
                                        <ArrowClockwiseIcon aria-hidden="true" />
                                        {t.restart}
                                    </button>
                                )}
                                {!aktif && !!st && (
                                    <button
                                        type="button"
                                        className="btn btn--small"
                                        disabled={!!jalan}
                                        onClick={() => kerja("layanan.mulai", k, t.startSent(nama))}
                                    >
                                        <PlayIcon aria-hidden="true" />
                                        {t.start}
                                    </button>
                                )}
                                {hak?.full && (
                                    <button
                                        type="button"
                                        className="icon-btn icon-btn--sm"
                                        aria-label={`${t.viewLog} ${nama}`}
                                        title={t.viewLog}
                                        onClick={() => {
                                            setLog(k);
                                            const l = terakhirDari(data, "diag.log", k);
                                            const umur = l
                                                ? Date.now() - Date.parse(l.selesaiPada ?? l.dimintaPada)
                                                : Infinity;
                                            if (umur > 30_000 && !sedangBerjalan(data, "diag.log", k)) mintaLog(k);
                                        }}
                                    >
                                        <FileTextIcon aria-hidden="true" />
                                    </button>
                                )}
                                {aktif && hak?.server && (
                                    <button
                                        type="button"
                                        className="icon-btn icon-btn--sm"
                                        aria-label={`${t.turnOff} ${nama}`}
                                        title={t.turnOff}
                                        disabled={!!jalan}
                                        onClick={() => setHenti(k)}
                                    >
                                        <StopIcon aria-hidden="true" />
                                    </button>
                                )}
                            </span>
                        </li>
                    );
                })}
            </ul>
            {henti && (
                <Confirm
                    title={t.offAsk(t.svc[henti] ?? henti)}
                    body={t.offBody}
                    no={t.cancel}
                    yes={t.turnOff}
                    danger
                    lang={lang}
                    onNo={() => setHenti(null)}
                    onYes={() => {
                        kerja("layanan.henti", henti);
                        setHenti(null);
                    }}
                />
            )}
            {log && (
                <OutputDialog
                    lang={lang}
                    title={t.svc[log] ?? log}
                    desc={t.logDesc}
                    hasil={terakhirDari(data, "diag.log", log)}
                    jalan={sedangBerjalan(data, "diag.log", log)}
                    run={() => mintaLog(log)}
                    file={`${log}.log`}
                    onClose={() => setLog(null)}
                />
            )}
        </>
    );
}

/** IRIS_IOT on or off, for every Asisten. While its command waits, the switch stands where it is going. */
export function HotspotSwitch({ lang, data, refresh }: Props) {
    const t = S[lang];
    // What was just asked, until the page has the command itself.
    const [mau, setMau] = useState<boolean | null>(null);
    useEffect(() => setMau(null), [data.perintah]);
    // Done on the PC, but the last beat is older: what it says about the hotspot is from before the command.
    const denyut = Date.parse(data.denyutTerakhir?.pada ?? "");
    const belumTerlihat = (p: Perintah) =>
        p.status === "selesai" && !!p.selesaiPada && Date.parse(p.selesaiPada) > denyut;
    const jalan = data.perintah.find(
        (p) => (p.aksi === "ap.nyala" || p.aksi === "ap.mati") && (BERJALAN(p) || belumTerlihat(p)),
    );
    const nyala = jalan ? jalan.aksi === "ap.nyala" : (mau ?? hotspotMenyala(data.denyutTerakhir?.modeJaringan));
    return (
        <label className="sw10">
            <span>
                <b>{t.hotspot}</b>
                <span className="small">{jalan || mau !== null ? t.hotspotWait : t.hotspotHint}</span>
            </span>
            <span className="switch">
                <input
                    type="checkbox"
                    role="switch"
                    checked={nyala}
                    disabled={mau !== null || !!jalan}
                    onChange={() => {
                        setMau(!nyala);
                        void kirim(data.server.id, nyala ? "ap.mati" : "ap.nyala", {}, lang).then((ok) => {
                            if (!ok) setMau(null);
                            refresh();
                        });
                    }}
                />
            </span>
        </label>
    );
}

/** The newest commands: what, how it stands, who asked, when. */
export function CommandList({
    lang,
    perintah,
    siapa,
}: {
    lang: Lang;
    perintah: Perintah[];
    siapa: (nim: string | null) => string;
}) {
    const t = S[lang];
    if (perintah.length === 0) return <p className="note">{t.noCommands}</p>;
    return (
        <Paged items={perintah} id="server-ops" size={5} lang={lang}>
            {(hal) => (
                <ul className="rows">
                    {hal.map((p) => (
                        <li key={p.id}>
                            <span>
                                <b>{labelPerintah(t, p)}</b>
                                <span className="small block">
                                    {[waktuPendek(p.selesaiPada ?? p.dimintaPada, lang), siapa(p.dimintaOleh)]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </span>
                            </span>
                            <StatusBadge t={t} p={p} />
                        </li>
                    ))}
                </ul>
            )}
        </Paged>
    );
}
