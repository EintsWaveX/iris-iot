/**
 * Ada Masalah?: what an Asisten
 * opens when something goes wrong mid session.
 *
 * - A row of live checks: the site's recent errors, the live relay, the
 *   PC's heartbeat, its services, the groups' data and the PC clock.
 * - Searchable problems by area, each with what was found right now and
 *   buttons that do the fix (or open where it is done).
 * - Still stuck: the PC Console, and a note into the session's history.
 */
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { CaretRightIcon, CheckCircleIcon, MagnifyingGlassIcon, WarningIcon } from "@phosphor-icons/react";
import Dialog from "../ui/Dialog";
import { getJson, href, jamMenit, postJson, useTick } from "../../lib/app";
import { ringkasCek } from "../../lib/console/band";
import { kelompokLabel } from "../../lib/labels";
import type { Lang } from "../../lib/language";
import { useSiaran, useSiaranStatus } from "../../lib/live/broadcast";
import { kirim, svcTone } from "../server/data";
import { jamLab } from "../shared/Instruments";
import TambahPraktikan from "./TambahPraktikan";
import UbahSesi from "./UbahSesi";
import type { ServerState } from "./data";
import { isOnline, type GroupRow, type SesiRunning } from "./types";
import { bacaKondisi, jamServer } from "../../lib/pc/server-facts";
import { HD } from "./helpStrings";

interface Waspada {
    galat: { jumlah: number; menit: number; ambang: number };
    gagalMasuk?: { nim: string; jenis: string; pada: string }[];
    panggilan?: {
        milikku: {
            id: number;
            pada: string;
            datang: { nama: string; kode: string | null } | null;
        } | null;
    };
}

interface Act {
    label: string;
    primary?: boolean;
    /** A fix that is done returns the line saying who did it and when (.fixed). */
    run?: () => void | string | Promise<void | string | undefined>;
    href?: string;
}

interface Issue {
    id: string;
    cat: keyof (typeof HD)["id"]["cat"];
    title: string;
    found: string;
    warn?: boolean;
    acts: Act[];
}

/** The checks that outlive the class. */
const SESUDAH = new Set(["layanan", "pc", "seelabs", "segar", "kunci"]);

export default function HelpDrawer({
    lang,
    open,
    onOpenChange,
    sesi,
    sisa,
    groups,
    servers,
    kunci,
    onKunci,
    onAnggota,
    onAbsensi,
    onGroup,
    onAnnounce,
    onServer,
    onSeelabs,
    onRefresh,
    saya,
    ended,
    bolehPc,
}: {
    lang: Lang;
    open: boolean;
    onOpenChange: (o: boolean) => void;
    sesi: SesiRunning;
    sisa: number;
    groups: GroupRow[];
    servers: ServerState | null;
    kunci: boolean;
    onKunci: (v: boolean) => void;
    /** The room with every group's members. */
    onAnggota: () => void;
    onAbsensi: () => void;
    onGroup: (id: number) => void;
    onAnnounce: () => void;
    onServer: () => void;
    onSeelabs: () => void;
    onRefresh: () => void;
    /** My assistant code, for the line a fix leaves ("oleh LAD"). */
    saya: string;
    /** The session has ended: only what still matters without a class is checked. */
    ended: boolean;
    /** May send the PC commands. */
    bolehPc: boolean;
}) {
    const h = HD[lang];
    const relay = useSiaranStatus();
    const [w, setW] = useState<Waspada | null>(null);
    const [q, setQ] = useState("");
    const [buka, setBuka] = useState<string | null>(null);
    const [note, setNote] = useState("");
    const [add, setAdd] = useState(false);
    const [ubah, setUbah] = useState(false);
    const [busyCall, setBusyCall] = useState(false);
    const [fixed, setFixed] = useState<Record<string, string>>({});
    // The checks read ages (the last beat, the clock): they tick here, and the
    // data behind them comes back whenever it changes.
    const tick = useTick(5_000);
    const muatW = () =>
        getJson<{ ok: boolean } & Waspada>("/api/session/waspada")
            .then((d) => d.ok && setW(d))
            .catch(() => {});
    useEffect(() => {
        if (open) void muatW();
    }, [open]);
    useSiaran(["sesi", "server", "online"], () => void muatW(), open);

    const d = pcDari(servers);
    const hb = d?.denyutTerakhir ?? null;
    const jamOff = jamMeleset(d);
    const pcOn = d ? isOnline(hb, d.batasLuringDetik) : false;
    const umur = hb ? Math.max(0, Math.round((Date.now() - Date.parse(hb.pada)) / 1000)) : null;
    const svc = Object.entries(hb?.layanan ?? {});
    const svcBad = svc.filter(([, st]) => svcTone(st) === "bad");
    const svcUp = svc.filter(([, st]) => svcTone(st) === "ok").length;
    const aktif = groups.filter((g) => g.sesiAktif);
    const sunyi = aktif.filter((g) => (g.telemetri?.count ?? 0) === 0);
    const absen = aktif.reduce((a, g) => a + Math.max(0, g.anggotaTotal - g.hadir), 0);
    const gagal = w?.gagalMasuk ?? [];
    const benar = groups.reduce((a, g) => a + g.benar, 0);
    const salah = groups.reduce((a, g) => a + (g.blankRinci ?? []).filter((b) => !b.benar).length, 0);
    const panggil = w?.panggilan?.milikku ?? null;
    // Three groups by name, then how many more.
    const daftarG = (xs: GroupRow[]) =>
        xs
            .slice(0, 3)
            .map((g) => kelompokLabel(g.nomor, lang))
            .join(", ") + (xs.length > 3 ? ` +${xs.length - 3}` : "");

    const sys: [boolean, string, string][] = [
        [
            !w || w.galat.jumlah < w.galat.ambang,
            h.sys.site,
            w && w.galat.jumlah >= w.galat.ambang ? h.sys.siteBad(w.galat.jumlah, w.galat.menit) : h.sys.siteOk,
        ],
        [relay === "live", h.sys.relay, relay === "live" ? h.sys.relayOk : h.sys.relayBad],
        [
            pcOn,
            d ? d.server.nama : h.sys.pc,
            !d ? h.sys.pcNone : pcOn && umur !== null ? h.sys.pcOk(umur) : h.sys.pcBad,
        ],
        [
            svcBad.length === 0,
            h.sys.svc,
            svcBad.length ? h.sys.svcBad(svcBad.map(([k]) => k).join(", ")) : h.sys.svcOk(svcUp),
        ],
        ...(ended
            ? []
            : [
                  [sunyi.length === 0, h.sys.data, sunyi.length ? h.sys.dataBad(daftarG(sunyi)) : h.sys.dataOk] as [
                      boolean,
                      string,
                      string,
                  ],
              ]),
        [!jamOff, h.sys.clock, jamOff ? h.sys.clockBad : h.sys.clockOk],
    ];

    async function extend(by: number) {
        const cur = sesi.durasiMenit ?? 150;
        const r = await postJson<{ ok: boolean; durasiMenit?: number }>("/api/session/durasi", {
            menit: cur + by,
        }).catch(() => ({ ok: false }) as { ok: boolean; durasiMenit?: number });
        if (!r.ok) {
            window.Toast?.show(h.extendFail, "warn");
            return;
        }
        const menit = r.durasiMenit ?? cur + by;
        onRefresh();
        const mulai = sesi.mulaiPada ? Date.parse(sesi.mulaiPada) : Date.now();
        return h.extendedBy(by, jamMenit(new Date()), saya, jamMenit(new Date(mulai + menit * 60_000)));
    }

    const close = () => onOpenChange(false);
    const issues: Issue[] = useMemo(() => {
        const list: Issue[] = [
            {
                id: "masuk",
                cat: "orang",
                title: h.masuk,
                warn: gagal.length > 0,
                found:
                    (gagal.length
                        ? h.masukFound(
                              gagal
                                  .slice(0, 4)
                                  .map(
                                      (x) =>
                                          `${x.nim} (${x.jenis === "kode" ? h.kodeSalah : h.bukanRoster}, ${jamLab(x.pada)})`,
                                  )
                                  .join(", "),
                          )
                        : h.masukNone) + (sesi.kodeMasuk ? h.masukCode(sesi.kodeMasuk) : ""),
                acts: [
                    {
                        label: h.addRoster,
                        primary: gagal.length > 0,
                        run: () => (close(), setAdd(true)),
                    },
                    // A wrong code twice locks that NIM; lift it here.
                    ...[...new Set(gagal.filter((x) => x.jenis === "kode").map((x) => x.nim))]
                        .slice(0, 3)
                        .map((nim) => ({
                            label: h.unlock(nim),
                            run: () => void bukaKunci(nim),
                        })),
                ],
            },
            {
                id: "pindah",
                cat: "orang",
                title: h.pindah,
                found: h.pindahFound,
                acts: [{ label: h.members, run: () => (close(), onAnggota()) }],
            },
            {
                id: "hadir",
                cat: "orang",
                title: h.hadir,
                found: h.hadirFound(absen),
                acts: [{ label: h.members, run: () => (close(), onAnggota()) }],
            },
            {
                id: "diam",
                cat: "data",
                title: h.diam,
                warn: sunyi.length > 0 && aktif.length > sunyi.length,
                found: sunyi.length ? h.diamFound(daftarG(sunyi)) : h.diamNone,
                acts: [
                    ...sunyi.slice(0, 2).map((g, i) => ({
                        label: h.openGroup(kelompokLabel(g.nomor, lang)),
                        primary: i === 0,
                        run: () => (close(), onGroup(g.id)),
                    })),
                    ...(sesi.kendali !== false ? [{ label: h.announce, run: () => (close(), onAnnounce()) }] : []),
                ],
            },
            {
                id: "delay",
                cat: "data",
                title: h.delay,
                warn: jamOff,
                found: h.delayFound(!jamOff),
                acts: d
                    ? [
                          {
                              label: h.sync,
                              primary: jamOff,
                              run: () => void kirim(d.server.id, "jam.selaraskan", {}, lang),
                          },
                      ]
                    : [],
            },
            {
                id: "layanan",
                cat: "server",
                title: h.layanan,
                warn: svcBad.length > 0,
                found: h.layananFound(svc.length ? svc.map(([k, st]) => `${k}: ${st}`).join(" · ") : h.sys.pcNone),
                acts: [
                    {
                        label: h.openServer,
                        primary: svcBad.length > 0,
                        run: () => (close(), onServer()),
                    },
                ],
            },
            {
                id: "pc",
                cat: "server",
                title: h.pc,
                warn: !!d && !pcOn,
                found: h.pcFound(pcOn),
                acts: [
                    ...(d
                        ? [
                              {
                                  label: h.konsol,
                                  href: href(lang, `/servers?id=${d.server.id}`),
                              },
                              ...(bolehPc
                                  ? [
                                        {
                                            label: h.net,
                                            run: () => void kirim(d.server.id, "diag.jaringan", {}, lang),
                                        },
                                    ]
                                  : []),
                          ]
                        : []),
                    { label: h.openServer, run: () => (close(), onServer()) },
                ],
            },
            {
                id: "waktu",
                cat: "sesi",
                title: h.waktu,
                warn: sisa <= 15,
                found: h.waktuFound(sisa),
                acts:
                    sesi.kendali !== false
                        ? [
                              { label: h.plus(15), run: () => extend(15) },
                              { label: h.plus(30), run: () => extend(30) },
                          ]
                        : [],
            },
            {
                id: "modul",
                cat: "sesi",
                title: h.modulT,
                found: h.modulFound(benar),
                acts:
                    sesi.kendali !== false
                        ? [
                              ...(benar === 0 ? [{ label: h.gantiModul, run: () => setUbah(true) }] : []),
                              { label: h.ubahKelas, run: () => setUbah(true) },
                          ]
                        : [],
            },
            {
                id: "asisten",
                cat: "sesi",
                title: h.asisten,
                found: h.asistenFound,
                acts: [{ label: h.openAbsen, run: () => (close(), onAbsensi()) }],
            },
            {
                id: "seelabs",
                cat: "nilai",
                title: h.seelabs,
                found: h.seelabsFound,
                acts: [{ label: h.guide, run: () => (close(), onSeelabs()) }],
            },
            {
                id: "segar",
                cat: "situs",
                title: h.segar,
                warn: relay === "putus",
                found: h.segarFound(relay === "live"),
                acts: [
                    {
                        label: h.reload,
                        run: () => (onRefresh(), window.Toast?.show(h.done, "ok")),
                    },
                ],
            },
            {
                id: "kunci",
                cat: "situs",
                title: h.kunci,
                warn: kunci,
                found: h.kunciFound(kunci),
                acts: kunci
                    ? [
                          {
                              label: h.hideKeys,
                              primary: true,
                              run: () => (onKunci(false), window.Toast?.show(h.done, "ok")),
                          },
                      ]
                    : [],
            },
        ];
        return ended ? list.filter((i) => SESUDAH.has(i.id)) : list;
        // tick re-runs the checks every 5 seconds while open.
    }, [lang, w, servers, groups, relay, kunci, sisa, tick, sesi, ended]);

    // The first problem that was spotted opens by itself.
    useEffect(() => {
        if (open && buka === null) setBuka((issues.find((i) => i.warn) ?? issues[0]).id);
    }, [open]);

    const cari = q.trim().toLowerCase();
    const shown = issues.filter((i) => !cari || `${i.title} ${i.found}`.toLowerCase().includes(cari));
    const cats = [...new Set(shown.map((i) => i.cat))];

    async function bukaKunci(nim: string) {
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/hadir", {
            aksi: "bukakunci",
            nim,
        }).catch(() => ({ ok: false, kode: "gagal" }));
        window.Toast?.show(
            r.ok ? h.unlocked(nim) : r.kode === "tidak_terkunci" ? h.notLocked : h.fail,
            r.ok ? "ok" : "danger",
        );
    }

    async function panggilDev(batal?: number) {
        setBusyCall(true);
        const r = await postJson<{ ok: boolean }>(
            "/api/session/panggil",
            batal ? { aksi: "batal", id: batal } : { aksi: "panggil", catatan: note.trim() },
        ).catch(() => ({ ok: false }));
        setBusyCall(false);
        if (!r.ok) return window.Toast?.show(h.fail, "danger");
        if (!batal) window.Toast?.show(h.callSent, "ok");
        void getJson<{ ok: boolean } & Waspada>("/api/session/waspada")
            .then((d) => d.ok && setW(d))
            .catch(() => {});
    }

    async function catat() {
        const r = await postJson<{ ok: boolean }>("/api/session/kejadian", {
            aksi: "tambah",
            sesiId: sesi.id,
            teks: note.trim(),
        }).catch(() => ({ ok: false }));
        if (!r.ok) return window.Toast?.show(h.fail, "danger");
        setNote("");
        setFixed((f) => ({ ...f, dev: h.notedAt(jamMenit(new Date())) }));
    }

    const actBtn = (id: string, a: Act): ReactNode =>
        a.href ? (
            <a key={a.label} className="btn btn--small" href={a.href}>
                {a.label}
            </a>
        ) : (
            <button
                key={a.label}
                type="button"
                className={`btn btn--small${a.primary ? " btn--primary" : ""}`}
                onClick={async () => {
                    const done = await a.run?.();
                    if (typeof done === "string") setFixed((f) => ({ ...f, [id]: done }));
                }}
            >
                {a.label}
            </button>
        );

    const cek = ringkasCek(sys, lang);
    return (
        <div className="v2">
            <Dialog open={open} onClose={close} title={h.title} sub={h.sub} size="side" lang={lang}>
                <ul className="checks">
                    {cek.warn.map(([l, v]) => (
                        <li key={l} className="warn">
                            <WarningIcon aria-hidden="true" />
                            <span>
                                <b>{l}</b> {v}
                            </span>
                        </li>
                    ))}
                    {cek.ok && (
                        <li className="ok">
                            <CheckCircleIcon aria-hidden="true" />
                            <span>{cek.ok}</span>
                        </li>
                    )}
                </ul>
                <label className="field search">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <input
                        type="search"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder={h.search}
                        aria-label={h.search}
                    />
                </label>
                <ul className="guides">
                    {shown.length === 0 && <li className="small">{h.empty}</li>}
                    {cats.map((c) => (
                        <Fragment key={c}>
                            <li className="pt-4 pb-1 t-label text-muted">{h.cat[c]}</li>
                            {shown
                                .filter((i) => i.cat === c)
                                .map((i) => {
                                    const isOpen = buka === i.id;
                                    return (
                                        <li key={i.id}>
                                            <button
                                                type="button"
                                                className="guide-q"
                                                aria-expanded={isOpen}
                                                aria-controls={`gd-${i.id}`}
                                                onClick={() => setBuka(isOpen ? null : i.id)}
                                            >
                                                <CaretRightIcon aria-hidden="true" />
                                                <span>{i.title}</span>
                                                {i.warn && <span className="badge badge--warn">{h.spotted}</span>}
                                            </button>
                                            {isOpen && (
                                                <div id={`gd-${i.id}`} className="guide__a">
                                                    <p>{i.found}</p>
                                                    {i.acts.length > 0 && (
                                                        <span className="guide__acts">
                                                            {i.acts.map((a) => actBtn(i.id, a))}
                                                        </span>
                                                    )}
                                                    {fixed[i.id] && (
                                                        <p className="fixline" role="status">
                                                            <CheckCircleIcon aria-hidden="true" />
                                                            {fixed[i.id]}
                                                        </p>
                                                    )}
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                        </Fragment>
                    ))}
                </ul>
                <div className="dev">
                    <h3 className="h3">{h.stuck}</h3>
                    <textarea
                        aria-label={h.note}
                        placeholder={h.notePh}
                        maxLength={300}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                    />
                    <div className="acts">
                        <button
                            type="button"
                            className="btn btn--small"
                            disabled={note.trim().length < 4}
                            onClick={() => void catat()}
                        >
                            {h.noteGo}
                        </button>
                        {!panggil || panggil.datang ? (
                            <button
                                type="button"
                                className="btn btn--small btn--primary"
                                disabled={busyCall}
                                onClick={() => void panggilDev()}
                            >
                                {h.callDev}
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="btn btn--small"
                                disabled={busyCall}
                                onClick={() => void panggilDev(panggil.id)}
                            >
                                {h.callCancel}
                            </button>
                        )}
                        {d && (
                            <a className="btn btn--small" href={href(lang, `/servers?id=${d.server.id}`)}>
                                {h.konsol}
                            </a>
                        )}
                    </div>
                    {fixed.dev && (
                        <p className="fixline" role="status">
                            <CheckCircleIcon aria-hidden="true" />
                            {fixed.dev}
                        </p>
                    )}
                    <p className="small" aria-live="polite">
                        {panggil
                            ? panggil.datang
                                ? h.callComing(
                                      panggil.datang.kode
                                          ? `${panggil.datang.nama} (${panggil.datang.kode})`
                                          : panggil.datang.nama,
                                  )
                                : h.callWait(jamLab(panggil.pada))
                            : h.callNote}
                    </p>
                </div>
            </Dialog>
            {/* beside the drawer: inside it they would stay hidden, since it closes first */}
            <UbahSesi
                lang={lang}
                open={ubah}
                onOpenChange={setUbah}
                sesi={sesi}
                benar={benar}
                salah={salah}
                onDone={onRefresh}
            />
            <TambahPraktikan
                lang={lang}
                open={add}
                onOpenChange={setAdd}
                groups={groups.map((g) => ({ nomor: g.nomor, aktif: g.sesiAktif }))}
                onAdded={onRefresh}
            />
        </div>
    );
}

/** The lab PC: the one server's detail, else the first listed server (a
 *  rig or a lab with a spare PC lists more than one). */
/** The clock off by the site's own measure; the heartbeat's flag only
 *  when there is none (chrony serving its own clock says "not synced" while
 *  the time can still be right). */
function jamMeleset(d: ReturnType<typeof pcDari>): boolean {
    const k = bacaKondisi(d?.server.kondisi);
    if (k && (k.selisihDetik !== null || k.jamSelisihMs !== null)) return jamServer(k).meleset;
    return d?.denyutTerakhir?.jamSelaras === false;
}

function pcDari(servers: ServerState | null) {
    if (servers?.detail) return servers.detail;
    const s = servers?.list[0];
    return s ? { server: s, denyutTerakhir: s.denyutTerakhir, batasLuringDetik: s.batasLuringDetik } : null;
}

/** Whether Ada Masalah? should show a yellow dot: the PC silent, a service
 *  down, the clock off, or a group that sent nothing while others did. */
/** How many of the band's checks need a look (the count on Ada Masalah?): the PC's heartbeat, its services, its clock,
 *  and groups that stopped sending while others send. */
export function jumlahMasalah(servers: ServerState | null, groups: GroupRow[]): number {
    const d = pcDari(servers);
    const hb = d?.denyutTerakhir ?? null;
    const aktif = groups.filter((g) => g.sesiAktif);
    const sunyi = aktif.filter((g) => (g.telemetri?.count ?? 0) === 0).length;
    return [
        !!d && !isOnline(hb, d.batasLuringDetik),
        Object.values(hb?.layanan ?? {}).some((st) => svcTone(st) === "bad"),
        jamMeleset(d),
        sunyi > 0 && sunyi < aktif.length,
    ].filter(Boolean).length;
}
