/**
 * Penilaian v2, Nilai TP's body: a tile per session (files in, press to narrow to it), the filter bar
 * (Kelompokku or Semua Kelompok, a name or NIM, the status), then the groups under their session, each a card with its
 * members and a foot by who holds it: mine (Unduh semua, Nilai), another's (Lihat), nobody's (Pegang Kelompok Ini).
 */
import { useState, type CSSProperties } from "react";
import {
    CaretRightIcon,
    DownloadSimpleIcon,
    LockSimpleIcon,
    MagnifyingGlassIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import { localeOf, postJson, tanggalPanjang } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { kelompokLabel } from "../../lib/labels";
import { simpanBlob } from "../../lib/save-file";
import { buatZip } from "../../lib/zip";
import Badge from "../ui/Badge";
import { gantiLabel } from "../ui/PillGanti";
import StateView from "../ui/StateView";
import { hariJamPendek, inisial } from "../tp/shared";
import { TPS } from "../tp/tpStrings";
import { PT } from "./pengaturanStrings";
import {
    filterGroups,
    memberBadge,
    memberFits,
    memberState,
    sessionKey,
    sessionTiles,
    statusCounts,
    type GroupFilter,
    type StatusFilter,
} from "./derive";
import { PEN } from "./penilaianStrings";
import type { AnggotaTp, DataKelompok, GrupDinilai, KelompokTp } from "./types";
import { Paged } from "../ui/Pager";

const groupColour = (n: number) => ({ "--g": `var(--group-${((Math.max(1, n) - 1) % 10) + 1})` }) as CSSProperties;
const pct = (n: number, all: number) => ({ "--w": `${all ? Math.round((100 * n) / all) : 0}%` }) as CSSProperties;

export default function Groups(props: {
    lang: Lang;
    modul: number;
    data: DataKelompok;
    onOpen(g: GrupDinilai, i: number): void;
    /** Reads the groups again (after a group is taken). */
    onReload(): void;
}) {
    const { lang, modul, data } = props;
    const t = TPS[lang];
    const p = PEN[lang];
    const [f, setF] = useState<GroupFilter>({ scope: "mine", q: "", status: "perlu", sesi: null });
    const set = (x: Partial<GroupFilter>) => setF((old) => ({ ...old, ...x }));

    if (!data.slot.length && !data.tanpaKelompok.length) return <StateView kind="empty" title={t.kosongRoster} />;
    // Once it is closed the cards stand there also without one file: who sent nothing is marked there.
    if (!data.hitung.masuk && data.keadaan !== "tutup")
        return <StateView kind="empty" title={p.noFiles(modul)} body={p.noFilesLine} />;

    const tiles = sessionTiles(data.slot);
    const label = (s: { hari: number; slot: number }) => t.sesiPilihan(t.hari[s.hari] ?? "", s.slot);
    const shown = filterGroups(data.slot, f);
    const counts = statusCounts(data.slot, f);
    const allGroups = data.slot.flatMap((s) => s.kelompok);
    const mineCount = allGroups.filter((g) => g.milikku).length;
    // Belum Masuk Kelompok: files whose NIM is on no session's roster, under Semua Kelompok with every session (as v1).
    const loose = f.scope === "all" && !f.sesi ? data.tanpaKelompok.filter((a) => memberFits(a, f)) : [];
    const tile = tiles.find((x) => x.key === f.sesi);
    const pressTile = (key: string) => (f.sesi === key ? set({ sesi: null }) : set({ sesi: key, scope: "all" })); // a session is everyone's groups there
    const card = (g: KelompokTp, list: AnggotaTp[], s?: { hari: number; slot: number }) => (
        <GroupCard
            key={g.nomor}
            lang={lang}
            modul={modul}
            g={g}
            shown={list}
            session={s}
            admin={!!data.bolehTanpaPemegang}
            closed={data.keadaan === "tutup"}
            onOpen={props.onOpen}
            onReload={props.onReload}
        />
    );
    const statuses: [StatusFilter, string][] = [
        ["all", t.fSemua],
        ["perlu", t.fPerlu],
        ["telat", t.fTelat],
        ["belum", t.fBelum],
    ];

    return (
        <div className="tpbody">
            <div className="tiles" role="group" aria-label={p.sessions}>
                {tiles.map((x) => (
                    <button key={x.key} type="button" aria-pressed={f.sesi === x.key} onClick={() => pressTile(x.key)}>
                        <span>
                            <b>{label(x)}</b>
                            <span className="small">{shortDate(x.tanggal, lang)}</span>
                        </span>
                        <span className="progress h-1.5">
                            <i style={pct(x.masuk, x.total)} />
                        </span>
                        <span className="mono small">
                            {x.masuk}/{x.total}
                        </span>
                    </button>
                ))}
            </div>
            <div className="fb fb--card" role="search">
                <div className="seg" role="group" aria-label={t.kelompokLabel}>
                    <button type="button" aria-pressed={f.scope === "mine"} onClick={() => set({ scope: "mine" })}>
                        {t.kelompokku}
                        <span className="n">{mineCount}</span>
                    </button>
                    <button type="button" aria-pressed={f.scope === "all"} onClick={() => set({ scope: "all" })}>
                        {t.semuaKelompok}
                        <span className="n">{allGroups.length}</span>
                    </button>
                </div>
                <label className="field field--grow">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <span className="sr">{t.cariPraktikan}</span>
                    <input
                        type="search"
                        placeholder={t.cariPraktikan}
                        value={f.q}
                        onChange={(e) => set({ q: e.target.value })}
                    />
                </label>
                <div className="seg tpf" role="group" aria-label={p.status}>
                    {statuses.map(([v, l]) => (
                        <button
                            key={v}
                            type="button"
                            aria-pressed={f.status === v}
                            data-tone={v === "perlu" ? "warn" : undefined}
                            onClick={() => set({ status: v })}
                        >
                            {l}
                            <span className="n">{counts[v]}</span>
                        </button>
                    ))}
                </div>
            </div>
            <p className="small tpsaid" role="status">
                {tile ? p.onlySession(label(tile)) : ""}
            </p>

            {f.scope === "mine" && !mineCount ? (
                <StateView
                    kind="empty"
                    title={t.kosongKelompokku}
                    action={
                        <button type="button" className="btn" onClick={() => set({ scope: "all" })}>
                            {t.lihatSemua}
                        </button>
                    }
                />
            ) : shown.length || loose.length ? (
                <>
                    {shown.map(({ slot: s, groups }) => (
                        <section key={sessionKey(s)} className="tpbody">
                            <h3 className="tpsess">
                                {t.slotInfo(t.hari[s.hari] ?? "", s.slot, tanggalPanjang(s.tanggal, lang))}
                            </h3>
                            <Paged items={groups} id="tp-kelompok" reset={[f]} size={20} lang={lang}>
                                {(hal) => (
                                    <div className="tpgrid">{hal.map(({ g, shown: list }) => card(g, list, s))}</div>
                                )}
                            </Paged>
                        </section>
                    ))}
                    {loose.length > 0 && (
                        <section className="tpbody">
                            <h3 className="tpsess">{t.tanpaKelompokH}</h3>
                            <p className="small">{t.tanpaKelompokHint}</p>
                            <div className="tpgrid">
                                {card(
                                    {
                                        nomor: 0,
                                        klp: null,
                                        pemegang: null,
                                        milikku: false,
                                        anggota: data.tanpaKelompok,
                                    },
                                    loose,
                                )}
                            </div>
                        </section>
                    )}
                </>
            ) : (
                <StateView
                    kind="empty"
                    title={t.tidakCocok}
                    action={
                        <button type="button" className="btn" onClick={() => set({ q: "", status: "all", sesi: null })}>
                            {p.showAll}
                        </button>
                    }
                />
            )}
        </div>
    );
}

function shortDate(iso: string, lang: Lang) {
    return new Date(`${iso}T00:00:00`).toLocaleDateString(localeOf(lang), {
        day: "numeric",
        month: "short",
    });
}

function GroupCard(props: {
    lang: Lang;
    modul: number;
    g: KelompokTp;
    /** The members the filter leaves. */
    shown: AnggotaTp[];
    /** The group's session, for Pegang Kelompok Ini (none for Belum Masuk Kelompok). */
    session?: { hari: number; slot: number };
    /** Grades a group nobody holds (Admin, Pencipta). */
    admin: boolean;
    /** The window has closed: no file now means none came. */
    closed: boolean;
    onOpen(g: GrupDinilai, i: number): void;
    onReload(): void;
}) {
    const { lang, modul, g } = props;
    const t = TPS[lang];
    const p = PEN[lang];
    const [busy, setBusy] = useState<string | null>(null);
    const states = g.anggota.map(memberState);
    const done = states.filter((s) => s === "done").length;
    const open = (i: number) => props.onOpen(g, i);

    const downloadAll = async () => {
        const withFiles = g.anggota.filter((a) => a.kirimanId && a.berkas > 0);
        const files: { nama: string; isi: Uint8Array<ArrayBuffer> }[] = [];
        let k = 0;
        for (const a of withFiles) {
            for (let i = 0; i < a.berkas; i++) {
                setBusy(t.mengunduh(++k, withFiles.length));
                const r = await fetch(`/api/tp/berkas?id=${a.kirimanId}&i=${i}&unduh=1`).catch(() => null);
                if (!r?.ok) continue;
                const m = (r.headers.get("content-disposition") ?? "").match(/filename\*=UTF-8''([^;]+)/);
                files.push({
                    nama: `${a.nim} ${m ? decodeURIComponent(m[1]) : `${a.nim}.pdf`}`,
                    isi: new Uint8Array(await r.arrayBuffer()),
                });
            }
        }
        setBusy(null);
        if (!files.length) return window.Toast?.show(t.berkasGagal, "warn");
        simpanBlob(`TP${modul}_${g.nomor ? `K${g.nomor}` : "lain"}${g.klp ? `_KLP${g.klp}` : ""}.zip`, buatZip(files));
    };

    const hold = async () => {
        if (!props.session) return;
        setBusy(p.hold);
        const body = { modul, hari: props.session.hari, slot: props.session.slot, nomor: g.nomor };
        type Answer = { ok: boolean; kode?: string; baru?: boolean };
        const r = await postJson<Answer>("/api/tp/pegang", body).catch((): Answer => ({
            ok: false,
            kode: "",
        }));
        setBusy(null);
        // Undo gives the seat back: a fresh one goes, a helper keeps their place without the group.
        const undo = async () => {
            await postJson("/api/tp/pegang", { ...body, lepas: true, baru: r.baru === true }).catch(() => null);
            props.onReload();
        };
        window.Toast?.show(
            r.ok ? p.holdOk : (p.holdErr[r.kode ?? ""] ?? p.holdFail),
            r.ok ? "ok" : "warn",
            r.ok ? { undo } : undefined,
        );
        props.onReload();
    };

    const allDone = done >= g.anggota.length;
    const grade = (
        <button
            type="button"
            className="btn btn--primary"
            onClick={() =>
                open(
                    Math.max(
                        0,
                        states.findIndex((s) => s === "perlu" || s === "telat"),
                    ),
                )
            }
        >
            {allDone ? t.nilaiKelompokSudah : t.nilaiKelompok}
        </button>
    );

    let foot;
    if (g.milikku) {
        foot = (
            <>
                <span className="small">
                    {t.dipegang} <b className="mono">{g.pemegang?.kode}</b> · {p.heldMine}
                </span>
                <span className="flex gap-2">
                    <button
                        type="button"
                        className="icon-btn"
                        aria-label={busy ?? t.unduhSemua}
                        title={busy ?? t.unduhSemua}
                        disabled={!!busy || !g.anggota.some((a) => a.berkas > 0)}
                        onClick={() => void downloadAll()}
                    >
                        <DownloadSimpleIcon aria-hidden="true" />
                    </button>
                    {grade}
                </span>
            </>
        );
    } else if (g.pemegang) {
        foot = (
            <>
                <span className="small">
                    <LockSimpleIcon aria-hidden="true" />
                    {t.dipegang} <b className="mono">{g.pemegang.kode}</b> · {p.heldOther}
                </span>
                <span className="flex gap-2">
                    <button type="button" className="btn" onClick={() => open(0)}>
                        {t.lihat}
                    </button>
                </span>
            </>
        );
    } else {
        foot = (
            <>
                <span className="small text-warn font-semibold">
                    <WarningIcon aria-hidden="true" />
                    {g.nomor ? p.free : t.tanpaPemegangAdmin}
                </span>
                <span className="flex gap-2">
                    {props.session && (
                        <button type="button" className="btn" disabled={!!busy} onClick={() => void hold()}>
                            {p.hold}
                        </button>
                    )}
                    {props.admin ? (
                        grade
                    ) : (
                        <button type="button" className="btn btn--ghost" onClick={() => open(0)}>
                            {t.lihat}
                        </button>
                    )}
                </span>
            </>
        );
    }

    return (
        <article className="tpg" style={groupColour(g.nomor)} data-mine={g.milikku}>
            <header className="flex items-center justify-between gap-3 py-3 px-4">
                <span className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="grp">
                        <i />
                        <b>{g.nomor ? kelompokLabel(g.nomor, lang) : t.tanpaKelompokH}</b>
                    </span>
                    {g.klp && <Badge tone="muted">KLP {g.klp}</Badge>}
                    {g.ganti && <Badge tone="muted">{gantiLabel(g.ganti, lang)}</Badge>}
                    {!!g.nilaiLain?.length && <Badge tone="warn">{t.nilaiLainPill(g.nilaiLain.join(", "))}</Badge>}
                </span>
                <Donut n={done} all={g.anggota.length} label={p.donut(done, g.anggota.length)} />
            </header>
            <Paged items={props.shown} id="tp-orang" size={20} lang={lang}>
                {(hal) => (
                    <ul className="tpms">
                        {hal.map((a) => {
                            const st = memberState(a);
                            const late = a.telatMenit ? t.telatMenit(a.telatMenit) : null;
                            const when = a.dikirimPada ? hariJamPendek(a.dikirimPada, lang) : "";
                            const line =
                                st === "done"
                                    ? p.gradedLine
                                    : st === "belum"
                                      ? props.closed || a.status === "kosong"
                                          ? p.notInClosed
                                          : p.notInOpen
                                      : late
                                        ? p.handedLate(when, late)
                                        : p.handedAt(when);
                            return (
                                <li key={a.nim}>
                                    <button
                                        type="button"
                                        className="tpm"
                                        data-st={st}
                                        onClick={() => open(g.anggota.indexOf(a))}
                                    >
                                        <span className="av">{inisial(a.nama)}</span>
                                        <span className="tpm__who">
                                            <b>{a.nama}</b>
                                            <span className="small">{line}</span>
                                        </span>
                                        <span className="flex justify-end">
                                            {a.kecuali && <Badge tone="muted">{PT[lang].pill}</Badge>}
                                            <Badge tone={memberBadge(a, lang).tone}>{memberBadge(a, lang).text}</Badge>
                                        </span>
                                        <CaretRightIcon aria-hidden="true" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Paged>
            <footer className="tpg__foot">{foot}</footer>
        </article>
    );
}

function Donut({ n, all, label }: { n: number; all: number; label: string }) {
    const c = 2 * Math.PI * 16;
    return (
        <span className="donut" role="img" aria-label={label}>
            <svg viewBox="0 0 40 40" aria-hidden="true">
                <circle r="16" cx="20" cy="20" />
                <circle
                    r="16"
                    cx="20"
                    cy="20"
                    className="donut__on"
                    style={{ strokeDasharray: `${all ? (c * n) / all : 0} ${c}` }}
                />
            </svg>
            <b className="mono">
                {n}/{all}
            </b>
        </span>
    );
}
