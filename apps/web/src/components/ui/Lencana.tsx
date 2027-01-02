/** What a person is, in small pieces: their code with the online dot, their role, their badges, their status. */
import { dict, sejak, useTick } from "../../lib/app";
import type { StatusOrang, Tier } from "../../lib/rights";
import { useLewat } from "../../lib/clock";
import { ONLINE_MS, sedangOnline } from "../../lib/team/presence";
import type { Lang } from "../../lib/language";
import { statusOrangLabel, tierLabel } from "../../lib/labels";
import Badge from "./Badge";

const T = dict({
    id: {
        on: "Online",
        off: "Offline",
        last: (s: string) => `Terakhir aktif ${s}`,
        pencipta: "Pencipta",
        penciptaSub: "Pembuat situs ini",
        devSub: "Ikut membangun situs ini (divisi ASO dan ARM)",
    },
    en: {
        on: "Online",
        off: "Offline",
        last: (s: string) => `Last active ${s}`,
        pencipta: "Creator",
        penciptaSub: "The creator of this site",
        devSub: "Helped build this site (ASO and ARM divisions)",
    },
});

/** A code chip whose dot is green while that person's app is open; hovering says when they were last active. */
export function KodeOnline({
    kode,
    saya,
    terakhirAktif,
    lang,
}: {
    kode: string | null;
    saya?: boolean;
    terakhirAktif: string | null;
    lang: Lang;
}) {
    const now = useTick(30_000);
    const t = T[lang];
    // Goes offline at the very moment, not on the next tick.
    const habis = useLewat(terakhirAktif ? Date.parse(terakhirAktif) + ONLINE_MS : null);
    const on = !habis && sedangOnline(terakhirAktif, now);
    return (
        <span
            className={`chip-a chip-on${saya ? " chip-a--me" : ""}`}
            data-online={on || undefined}
            title={on ? t.on : terakhirAktif ? t.last(sejak(terakhirAktif, lang, now)) : t.off}
        >
            {kode ?? "?"}
            <span className="sr">{on ? t.on : t.off}</span>
        </span>
    );
}

const PERAN = { admin: "warn", pengelola: "accent", asisten: "muted" } as const;
export const PeranBadge = ({ tier, lang }: { tier: Tier; lang: Lang }) => (
    <Badge tone={PERAN[tier]}>{tierLabel(tier, lang)}</Badge>
);

const STATUS = { aktif: "ok", cuti: "warn", nonaktif: "muted", alumni: "muted" } as const;
export const StatusBadge = ({ status, lang }: { status: StatusOrang; lang: Lang }) => (
    <Badge tone={STATUS[status]}>{statusOrangLabel(status, lang)}</Badge>
);

/** Pencipta and DEV; each says what it means on hover and to a screen reader. */
export function LencanaOrang({ badges, lang }: { badges: string[]; lang: Lang }) {
    const t = T[lang];
    const isi = [
        { k: "pencipta", nama: t.pencipta, sub: t.penciptaSub, tone: "accent" },
        { k: "dev", nama: "DEV", sub: t.devSub, tone: "muted" },
    ] as const;
    return isi
        .filter((b) => badges.includes(b.k))
        .map((b) => (
            <span key={b.k} title={b.sub}>
                <Badge tone={b.tone}>{b.nama}</Badge>
                <span className="sr">{b.sub}</span>
            </span>
        ));
}
