/** Small pieces every state of the PC console shares: the facts, a note, a status line, and how a request reads. */
import { type ReactNode } from "react";
import { MonitorIcon, TerminalWindowIcon } from "@phosphor-icons/react";
import { tanggalPanjang } from "../../../lib/app";
import type { Lang } from "../../../lib/language";
import { hariLabel, modulLabel, slotLabel } from "../../../lib/labels";
import { jamWib, tanggalWib } from "../../reports/data";
import { type KonsolData, type KonsolRow } from "./data";

export const TARGET_IKON = { terminal: TerminalWindowIcon, ":0": MonitorIcon };

/** The shortest reason the server takes. */
export const ALASAN_MIN = 5;

export const waktu = (iso: string, lang: Lang) => `${tanggalPanjang(tanggalWib(iso), lang)} · ${jamWib(iso)}`;

export const lamaMenit = (r: KonsolRow) =>
    r.mulai && r.selesai ? Math.max(1, Math.round((Date.parse(r.selesai) - Date.parse(r.mulai)) / 60_000)) : null;

export function sesiTeks(s: NonNullable<KonsolData["sesi"]>, lang: Lang) {
    const d = new Date(`${s.tanggal}T00:00:00+07:00`).getUTCDay();
    const hari = hariLabel(d === 0 ? 7 : d, lang);
    return `${hari}${s.slot ? ` ${slotLabel(s.slot)}` : ""}, ${modulLabel(s.modul, lang)}`;
}

export function Facts({ rows }: { rows: [string, string][] }) {
    return (
        <dl className="kpc-facts">
            {rows.map(([a, b]) => (
                <div key={a}>
                    <dt>{a}</dt>
                    <dd>{b}</dd>
                </div>
            ))}
        </dl>
    );
}

/** One message in the card, for the states where there is only waiting. */
export function Pesan({
    icon,
    title,
    body,
    children,
}: {
    icon: ReactNode;
    title: string;
    body: string;
    children?: ReactNode;
}) {
    return (
        <div className="kpc-pesan" role="status">
            {icon}
            <h2>{title}</h2>
            <p>{body}</p>
            {children}
        </div>
    );
}

export function Status({ icon, text, action }: { icon: ReactNode; text: string; action?: ReactNode }) {
    return (
        <div className="pkstatus" role="status">
            {icon}
            <span>{text}</span>
            {action}
        </div>
    );
}

/* --------------------------------------------------------------- done */
