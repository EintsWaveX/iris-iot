/**
 * Server (mockup 04 d-server): a side sheet with what a running session needs from the PC, so nobody leaves the
 * Konsol: a summary naming the groups that stopped sending, the health figures, the services with restart and log
 * and stop, the hotspot switch and the newest commands. Those are the /servers page's own parts.
 */
import type { CSSProperties } from "react";
import { HardDrivesIcon } from "@phosphor-icons/react";
import Dialog from "../v2/Dialog";
import { CommandList, HotspotSwitch, ServiceList } from "../server/ops";
import Lalu from "../ui/Lalu";
import { href } from "../../lib/app";
import { kelompokLabel, tri } from "../../lib/labels";
import { tampil } from "../../lib/nomor-tampil";
import type { Lang } from "../../lib/kelas";
import type { Strings } from "./strings";
import type { ServerState } from "./data";
import { isOnline, type AsistenRef, type GroupRow } from "./types";
import { durasiLabel } from "../../lib/labels";
import { namaAsisten } from "../../lib/people";
import { BAND } from "./bandStrings";

function uptime(sec: number | null | undefined, lang: Lang): string {
    if (!sec) return "·";
    return durasiLabel(Math.floor(sec / 60), lang);
}

export default function ServerDrawer({
    t,
    lang,
    open,
    onOpenChange,
    servers,
    refresh,
    asisten,
    groups,
    onGroup,
}: {
    t: Strings;
    lang: Lang;
    open: boolean;
    onOpenChange: (o: boolean) => void;
    servers: ServerState | null;
    refresh: () => void;
    asisten: Map<string, AsistenRef>;
    /** The session's groups: the summary names the ones that stopped sending, each opens its group. */
    groups: GroupRow[];
    onGroup: (id: number) => void;
}) {
    const d = servers?.detail ?? null;
    const list = servers?.list ?? [];
    const hb = d?.denyutTerakhir ?? null;
    const on = d ? isOnline(hb, d.batasLuringDetik) : false;

    const b = BAND[lang];
    const aktif = groups.filter((g) => g.sesiAktif);
    // groups silent while others send (all silent is before anyone starts)
    const sunyi = aktif.filter((g) => (g.telemetri?.count ?? 0) === 0);
    const diam = sunyi.length < aktif.length ? sunyi : [];
    const pct = (v: number | null | undefined) => (v != null ? `${Math.round(v)}%` : "–");
    return (
        <div className="v2">
            <Dialog
                open={open}
                onClose={() => onOpenChange(false)}
                title={t.drawerTitle}
                sub={t.drawerSub}
                size="side"
                lang={lang}
            >
                {list.length === 0 ? (
                    <p className="note">{t.drawerNone}</p>
                ) : !d ? (
                    <>
                        <p className="small">
                            {tri(
                                lang,
                                "Sesi ini belum memakai server tertentu. Pilih server untuk layanan, hotspot dan perintahnya.",
                                "This session isn't tied to one server yet. Pick a server for its services, hotspot and commands.",
                            )}
                        </p>
                        <ul className="rows">
                            {list.map((s) => {
                                const up = isOnline(s.denyutTerakhir, s.batasLuringDetik);
                                return (
                                    <li key={s.id}>
                                        <a href={href(lang, `/servers?id=${s.id}`)}>
                                            <b>{s.nama}</b>
                                        </a>
                                        <span className="small">
                                            <Lalu iso={s.denyutTerakhir?.pada} lang={lang} />
                                        </span>
                                        <span className={`badge badge--${up ? "ok" : "danger"}`}>
                                            {up ? t.online : t.offlineS}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    </>
                ) : (
                    <>
                        <div className="srvsum" data-tone={on && diam.length === 0 ? "ok" : "warn"}>
                            <span className="tile" aria-hidden="true">
                                <HardDrivesIcon />
                            </span>
                            <div>
                                <b>
                                    {on ? b.srvOk : b.srvOff} {diam.length ? b.srvDiam(diam.length) : b.srvSemua}
                                </b>
                                {diam.length > 0 && (
                                    <span className="flex flex-wrap gap-1.5">
                                        {diam.map((g) => (
                                            <button
                                                key={g.id}
                                                type="button"
                                                className="gchip"
                                                style={{ "--g": `var(--group-${tampil(g.nomor)})` } as CSSProperties}
                                                onClick={() => (onOpenChange(false), onGroup(g.id))}
                                            >
                                                {kelompokLabel(g.nomor, lang)}
                                            </button>
                                        ))}
                                    </span>
                                )}
                            </div>
                        </div>
                        <dl className="figs figs--srv">
                            <div>
                                <dt>{d.server.nama}</dt>
                                <dd>
                                    <span className={`badge badge--${on ? "ok" : "danger"}`}>
                                        {on ? t.online : t.offlineS}
                                    </span>
                                </dd>
                            </div>
                            <div>
                                <dt>{b.denyut}</dt>
                                <dd className="mono">
                                    <Lalu iso={hb?.pada} lang={lang} />
                                </dd>
                            </div>
                            <div>
                                <dt>{b.menyala}</dt>
                                <dd className="mono">{uptime(hb?.uptimeSec, lang)}</dd>
                            </div>
                            <div>
                                <dt>{t.clock}</dt>
                                <dd>{hb?.jamSelaras ? t.clockOk : t.clockBad}</dd>
                            </div>
                            <div>
                                <dt>CPU</dt>
                                <dd className="mono">{pct(hb?.cpu)}</dd>
                            </div>
                            <div>
                                <dt>{b.memori}</dt>
                                <dd className="mono">{pct(hb?.memori)}</dd>
                            </div>
                            <div>
                                <dt>{b.suhu}</dt>
                                <dd className="mono">{hb?.suhu != null ? `${Math.round(hb.suhu)}°C` : "–"}</dd>
                            </div>
                            <div>
                                <dt>Disk</dt>
                                <dd className="mono">{pct(hb?.disk)}</dd>
                            </div>
                        </dl>
                        <h3 className="h3">{t.services}</h3>
                        <ServiceList lang={lang} data={d} refresh={refresh} />
                        <HotspotSwitch lang={lang} data={d} refresh={refresh} />
                        <h3 className="h3">{t.commands}</h3>
                        <CommandList
                            lang={lang}
                            perintah={d.perintah}
                            siapa={(nim) => (nim ? namaAsisten(asisten.get(nim), nim) : "")}
                        />
                        <a className="btn btn--small" href={href(lang, `/servers?id=${d.server.id}`)}>
                            {t.drawerOpenFull}
                        </a>
                    </>
                )}
            </Dialog>
        </div>
    );
}
