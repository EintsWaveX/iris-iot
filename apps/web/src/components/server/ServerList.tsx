/** The PCs as a rack: one wide row each, with who and where, two live figures over their day, and its services side by side. */
import { useState, type MouseEvent } from "react";
import { PlugsIcon, PlusIcon } from "@phosphor-icons/react";
import Badge from "../ui/Badge";
import PageHeader from "../ui/PageHeader";
import LoadView from "../ui/LoadView";
import StateView from "../ui/StateView";
import Lalu from "../ui/Lalu";
import { getJson, useTick } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/language";
import { durasiLabel } from "../../lib/labels";
import { urutkanLayanan } from "../../lib/pc/server-facts";
import { alamatServer } from "../../lib/pc/server-tab";
import Enroll, { type ServerAda } from "./Enroll";
import {
    denganDenyut,
    isOnline,
    svcTone,
    TONE_BADGE,
    useDenyutLangsung,
    type Bisa,
    type Riwayat,
    type ServerRow,
} from "./data";
import { S } from "./strings";

/** A day of one reading, on the scale its chart uses. */
function Spark({ vals, lo, hi }: { vals: (number | null | undefined)[]; lo: number; hi: number }) {
    const ada = vals.filter((v): v is number => v != null);
    if (ada.length < 2) return <span className="spark" />;
    const titik = ada.map(
        (v, i) =>
            `${((i / (ada.length - 1)) * 100).toFixed(1)},${(32 - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * 32).toFixed(1)}`,
    );
    return (
        <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="spark" aria-hidden="true">
            <polyline points={titik.join(" ")} />
        </svg>
    );
}

export default function ServerList({
    lang,
    bisa,
    dari,
    onOpen,
}: {
    lang: Lang;
    bisa: Bisa;
    dari: string | null;
    onOpen: (id: number) => void;
}) {
    const t = S[lang];
    const [pasang, setPasang] = useState<"baru" | ServerAda | null>(null);
    useTick(5_000); // Online turns into Offline by the clock
    const poll = usePoll(
        async () => {
            const d = await getJson<{ ok: boolean; server: ServerRow[] }>("/api/server");
            if (!d.ok) throw new Error("server");
            const hist: Record<number, Riwayat> = {};
            await Promise.all(
                d.server
                    .filter((s) => s.terdaftar)
                    .map(async (s) => {
                        const r = await getJson<{ ok: boolean } & Riwayat>(
                            `/api/server/${s.id}?aksi=riwayat&rentang=24h`,
                        ).catch(() => null);
                        if (r?.ok) hist[s.id] = r;
                    }),
            );
            return { list: d.server, hist };
        },
        60_000,
        true,
        ["server"],
    );
    useDenyutLangsung(
        true,
        (d) => poll.ubah((x) => ({ ...x, list: x.list.map((s) => denganDenyut(s, d)) })),
        poll.refresh,
    );
    const { list = [], hist = {} } = poll.data ?? {};
    const st = (s: ServerRow) =>
        !s.terdaftar ? "wait" : isOnline(s.denyutTerakhir, s.batasLuringDetik) ? "on" : "off";
    const jumlah = (x: string) => list.filter((s) => st(s) === x).length;
    const urut = [...list].sort(
        (a, b) => Number(st(b) === "on") - Number(st(a) === "on") || a.nama.localeCompare(b.nama),
    );
    const terakhir = list
        .map((s) => s.denyutTerakhir?.pada ?? "")
        .sort()
        .at(-1);

    const tombol = bisa.full && (
        <button type="button" className="btn btn--primary" onClick={() => setPasang("baru")}>
            <PlusIcon aria-hidden="true" />
            {t.register}
        </button>
    );

    function baris(s: ServerRow) {
        const k = st(s);
        const d = s.denyutTerakhir;
        const seri = hist[s.id]?.seri ?? [];
        const angka = (
            nama: string,
            v: number | null | undefined,
            unit: string,
            vals: (number | null | undefined)[],
            lo: number,
            hi: number,
        ) => (
            <span title={t.day24}>
                <span className="small">{nama}</span>
                <b className="mono">{v != null ? `${Math.round(v)} ${unit}` : "–"}</b>
                <Spark vals={vals} lo={lo} hi={hi} />
            </span>
        );
        return (
            <li key={s.id} className="card pc10">
                <div className="grid gap-1.5">
                    <h2>
                        <a
                            href={alamatServer(s.id, dari ? "siap" : "ring", dari)}
                            onClick={(e: MouseEvent) => {
                                if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                                e.preventDefault();
                                onOpen(s.id);
                            }}
                        >
                            {s.nama}
                        </a>
                        <Badge tone={k === "on" ? "ok" : k === "off" ? "danger" : "muted"}>
                            {k === "on" ? t.online : k === "off" ? t.offline : t.waiting}
                        </Badge>
                    </h2>
                    <p className="small pc10__where">
                        {s.lokasi}
                        {s.lokasi && s.alamatLan && " · "}
                        {s.alamatLan && <span className="mono">{s.alamatLan}</span>}
                        {k === "on" &&
                            !!d?.uptimeSec &&
                            ` · ${t.upSince(durasiLabel(Math.floor(d.uptimeSec / 60), lang))}`}
                    </p>
                </div>
                {k === "on" ? (
                    <>
                        <div className="pc10__m">
                            {angka(
                                t.cpu,
                                d?.cpu,
                                "%",
                                seri.map((x) => x.cpu),
                                0,
                                100,
                            )}
                            {angka(
                                t.temp,
                                d?.suhu,
                                "°C",
                                seri.map((x) => x.suhu),
                                30,
                                90,
                            )}
                        </div>
                        <ul className="m-0 p-0 list-none grid gap-2 tablet:grid-cols-3">
                            {urutkanLayanan(d?.layanan).map(([nama, v]) => (
                                <li key={nama} className="svc10">
                                    <b>{t.svc[nama] ?? nama}</b>
                                    <Badge tone={TONE_BADGE[svcTone(v)]}>{t.st[svcTone(v)]}</Badge>
                                </li>
                            ))}
                        </ul>
                    </>
                ) : (
                    <div className="pc10__off" data-st={k}>
                        <PlugsIcon aria-hidden="true" />
                        <span>{d ? <Lalu iso={d.pada} lang={lang} fmt={t.offlineSince} /> : t.neverBeat}</span>
                        {k === "wait" && bisa.full && (
                            <button
                                type="button"
                                className="btn btn--small"
                                onClick={() => setPasang({ id: s.id, kode: s.kode, nama: s.nama })}
                            >
                                {t.setupContinue}
                            </button>
                        )}
                    </div>
                )}
            </li>
        );
    }

    return (
        <>
            <PageHeader title={t.title} context={t.lead} action={list.length > 0 && tombol} />
            {!poll.data ? (
                <LoadView lang={lang} poll={poll} loading={t.loading} failed={t.loadFail} body={t.loadFailBody} />
            ) : list.length === 0 ? (
                <StateView
                    kind="empty"
                    title={t.emptyTitle}
                    body={bisa.full ? t.emptyBody : t.emptyAsk}
                    action={tombol}
                />
            ) : (
                <>
                    {poll.errors > 1 && !poll.ditolak && (
                        <p className="gbanner gbanner--warn mt-8 -mb-4" role="status">
                            {t.offlineBanner}
                        </p>
                    )}
                    <dl className="figs figs10">
                        <div>
                            <dt>{t.online}</dt>
                            <dd>{jumlah("on")}</dd>
                        </div>
                        <div>
                            <dt>{t.offline}</dt>
                            <dd>{jumlah("off")}</dd>
                        </div>
                        {jumlah("wait") > 0 && (
                            <div>
                                <dt>{t.waiting}</dt>
                                <dd>{jumlah("wait")}</dd>
                            </div>
                        )}
                        <div>
                            <dt>{t.lastReport}</dt>
                            <dd className="text-[1.15rem] leading-[1.4]">
                                {terakhir ? <Lalu iso={terakhir} lang={lang} /> : t.never}
                            </dd>
                        </div>
                    </dl>
                    <ul className="pcs10">{urut.map(baris)}</ul>
                </>
            )}
            {pasang && (
                <Enroll
                    lang={lang}
                    server={pasang === "baru" ? undefined : pasang}
                    onClose={() => {
                        setPasang(null);
                        poll.refresh();
                    }}
                    onOpen={(id) => {
                        setPasang(null);
                        onOpen(id);
                    }}
                />
            )}
        </>
    );
}
