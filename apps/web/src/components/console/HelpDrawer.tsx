/**
 * Ada Masalah? (Phase 10, mockup c12-run help center): what an Asisten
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
import { dict, getJson, href, jamMenit, postJson, useTick } from "../../lib/app";
import { ringkasCek } from "../../lib/konsol-band";
import { kelompokLabel, laluLabel } from "../../lib/labels";
import type { Lang } from "../../lib/kelas";
import { useSiaran, useSiaranStatus } from "../../lib/siaran";
import { kirim, svcTone } from "../server/data";
import { jamLab } from "../shared/Instruments";
import TambahPraktikan from "./TambahPraktikan";
import UbahSesi from "./UbahSesi";
import type { ServerState } from "./data";
import { isOnline, type GroupRow, type SesiRunning } from "./types";
import { bacaKondisi, jamServer } from "../../lib/server-shared";

const HD = dict({
    id: {
        title: "Ada Masalah?",
        sub: "Dicek otomatis tiap 10 detik. Yang kuning perlu dilihat.",
        sys: {
            site: "Situs",
            siteOk: "normal",
            siteBad: (n: number, m: number) => `${n} galat ${m} menit terakhir`,
            relay: "Siaran langsung",
            relayOk: "terhubung",
            relayBad: "terputus, data diambil berkala",
            pc: "PC Server",
            pcOk: (s: number) => `denyut ${laluLabel(s, "id")}`,
            pcBad: "tidak ada denyut",
            pcNone: "belum ada server",
            svc: "Layanan",
            svcOk: (n: number) => `${n} aktif`,
            svcBad: (x: string) => `${x} tidak aktif`,
            data: "Data kelompok",
            dataOk: "semua mengirim",
            dataBad: (x: string) => `${x} belum mengirim`,
            clock: "Jam PC Server",
            clockOk: "selaras",
            clockBad: "tidak selaras",
        },
        search: "Cari: masuk, data, broker, SeeLabs…",
        spotted: "Terdeteksi",
        cat: {
            orang: "Praktikan dan Kelompok",
            data: "Papan dan Data",
            server: "Server",
            sesi: "Sesi",
            nilai: "Nilai dan SeeLabs",
            situs: "Situs dan Proyektor",
        },
        masuk: "Praktikan tidak bisa masuk",
        masukFound: (list: string) => `Gagal masuk 10 menit terakhir: ${list}.`,
        masukNone: "Tidak ada percobaan gagal 10 menit terakhir.",
        masukCode: (k: string) => ` Kode masuk sesi ini: ${k}.`,
        kodeSalah: "kode salah",
        bukanRoster: "tidak di roster",
        addRoster: "Tambah ke Roster",
        unlock: (nim: string) => `Buka Kunci ${nim}`,
        unlocked: (nim: string) => `Kunci ${nim} dibuka. Minta dia memasukkan kode lagi.`,
        notLocked: "NIM ini sudah tidak terkunci.",
        pindah: "Praktikan di kelompok yang salah",
        pindahFound:
            "Buka kelompoknya, bagian Anggota, lalu Pindah Kelompok. Alasannya dicatat dan roster mingguan tidak berubah.",
        members: "Lihat Anggota",
        openAbsen: "Buka Absensi Asisten",
        hadir: "Hadir tapi tercatat tidak hadir",
        hadirFound: (n: number) =>
            n ? `${n} praktikan belum tercatat masuk.` : "Semua praktikan sudah tercatat masuk.",
        diam: "Papan kelompok tidak mengirim data",
        diamFound: (x: string) => `${x} belum mengirim data di sesi ini.`,
        diamNone: "Semua kelompok sudah mengirim data.",
        openGroup: (g: string) => `Buka ${g}`,
        announce: "Umumkan",
        delay: "Delay di jurnal aneh",
        delayFound: (ok: boolean) =>
            ok
                ? "Jam PC Server selaras dengan situs. Papan memakai jam PC Server lewat NTP."
                : "Jam PC Server tidak selaras dengan situs. Selaraskan dulu, lalu minta kelompok mengulang pengukuran.",
        sync: "Sinkronkan Jam PC Server",
        layanan: "Broker atau layanan modul mati",
        layananFound: (x: string) => x,
        openServer: "Buka Laci Server",
        pc: "PC Server tidak merespons",
        pcFound: (ok: boolean) =>
            ok
                ? "Denyut normal. Kalau berhenti lebih dari 2 menit, banner merah muncul di atas papan."
                : "PC Server tidak mengirim denyut. Cek daya dan jaringan PC Server, lalu lihat Konsol PC Server.",
        konsol: "Konsol PC Server",
        net: "Diagnosis Jaringan",
        waktu: "Waktu kurang",
        waktuFound: (n: number) => `Sisa ${n} menit. Perpanjang tetap sebelum slot berikutnya.`,
        plus: (n: number) => `+${n} Menit`,
        extendFail: "Tidak bisa diperpanjang lagi.",
        asisten: "Asisten harus pergi",
        asistenFound:
            "Catat penggantinya di Absensi Asisten. Satu kelompok diserahkan lewat Ganti Asisten di panel kelompoknya.",
        seelabs: "Akun SeeLabs tidak melihat kelompoknya",
        seelabsFound:
            "SeeLabs hanya menampilkan kelompok shift yang dicentang di Input Jaga (paling banyak 2 shift sehari).",
        guide: "Panduan SeeLabs",
        segar: "Halaman tidak memperbarui sendiri",
        segarFound: (live: boolean) =>
            live ? "Siaran langsung terhubung." : "Siaran langsung terputus. Data tetap diambil tiap beberapa detik.",
        reload: "Muat Ulang Data",
        kunci: "Kunci jawaban tampil di proyektor",
        kunciFound: (on: boolean) =>
            on ? "Tampilkan Kunci menyala di layar ini." : "Tampilkan Kunci mati di layar ini.",
        hideKeys: "Sembunyikan Semua Kunci",
        done: "Dikerjakan.",
        stuck: "Belum Ketemu?",
        modulT: "Salah modul atau jenis kelas",
        modulFound: (benar: number) =>
            benar
                ? `Sudah ada ${benar} blank benar, jadi modul tidak bisa diganti lagi; buat sesi baru. Jenis kelas masih bisa diubah sebelum nilai dikirim.`
                : "Bisa diganti selama belum ada blank benar; isian yang salah ikut terhapus. Jenis kelas bisa diubah sebelum nilai dikirim.",
        gantiModul: "Ganti Modul",
        ubahKelas: "Ubah Jenis Kelas",
        callDev: "Panggil DEV",
        callSent: "DEV dipanggil. Mereka melihatnya di halaman mana pun di situs.",
        callWait: (jam: string) => `Menunggu DEV sejak ${jam}.`,
        callComing: (nama: string) => `${nama} sedang menuju lab.`,
        callCancel: "Batalkan Panggilan",
        callNote: "Isi catatan di bawah dulu kalau perlu, catatannya ikut terkirim.",
        note: "Catat kejadian di riwayat sesi",
        notePh: "Tulis yang terjadi; catatannya ikut terkirim ke DEV.",
        noteGo: "Catat di Riwayat Kelas",
        notedAt: (j: string) => `Dicatat di Riwayat Kelas ${j}.`,
        extendedBy: (n: number, j: string, oleh: string, end: string) =>
            `Diperpanjang ${n} menit ${j} oleh ${oleh}. Selesai ${end}.`,
        fail: "Tidak bisa sekarang. Coba lagi.",
        empty: "Tidak ada yang cocok.",
    },
    en: {
        title: "Something Wrong?",
        sub: "Checked every 10 seconds. Yellow needs a look.",
        sys: {
            site: "Site",
            siteOk: "normal",
            siteBad: (n: number, m: number) => `${n} errors in ${m} minutes`,
            relay: "Live relay",
            relayOk: "connected",
            relayBad: "down, data polled instead",
            pc: "PC Server",
            pcOk: (s: number) => `beat ${laluLabel(s, "en")}`,
            pcBad: "no heartbeat",
            pcNone: "no server yet",
            svc: "Services",
            svcOk: (n: number) => `${n} up`,
            svcBad: (x: string) => `${x} not running`,
            data: "Group data",
            dataOk: "all sending",
            dataBad: (x: string) => `${x} sent nothing yet`,
            clock: "PC Server clock",
            clockOk: "in sync",
            clockBad: "out of sync",
        },
        search: "Search: sign in, data, broker, SeeLabs…",
        spotted: "Spotted",
        cat: {
            orang: "Students and groups",
            data: "Boards and data",
            server: "Server",
            sesi: "The session",
            nilai: "Scores and SeeLabs",
            situs: "Site and projector",
        },
        masuk: "A student can't sign in",
        masukFound: (list: string) => `Failed sign ins in the last 10 minutes: ${list}.`,
        masukNone: "No failed sign ins in the last 10 minutes.",
        masukCode: (k: string) => ` This session's sign in code: ${k}.`,
        kodeSalah: "wrong code",
        bukanRoster: "not on the roster",
        addRoster: "Add to the Roster",
        unlock: (nim: string) => `Unlock ${nim}`,
        unlocked: (nim: string) => `${nim} is unlocked. Ask them to enter the code again.`,
        notLocked: "This NIM isn't locked anymore.",
        pindah: "A student is in the wrong group",
        pindahFound: "Open their group, Members, then Move Group. The reason is recorded and the weekly roster stays.",
        members: "See Members",
        openAbsen: "Open Assistant Attendance",
        hadir: "Here but marked absent",
        hadirFound: (n: number) => (n ? `${n} students have no sign in yet.` : "Every student is signed in."),
        diam: "A group's board sends nothing",
        diamFound: (x: string) => `${x} sent no data in this session yet.`,
        diamNone: "Every group has sent data.",
        openGroup: (g: string) => `Open ${g}`,
        announce: "Announce",
        delay: "The journal's delays look wrong",
        delayFound: (ok: boolean) =>
            ok
                ? "The PC Server clock is in sync with the site. Boards take the PC Server's time over NTP."
                : "The PC Server clock is out of sync with the site. Sync it, then have the groups measure again.",
        sync: "Sync the PC Server Clock",
        layanan: "The broker or a module service is down",
        layananFound: (x: string) => x,
        openServer: "Open the Server Drawer",
        pc: "The PC Server doesn't respond",
        pcFound: (ok: boolean) =>
            ok
                ? "Heartbeat normal. If it stops for over 2 minutes, a red banner shows above the board."
                : "The PC Server sends no heartbeat. Check its power and network, then the PC Server Console.",
        konsol: "PC Server Console",
        net: "Network Check",
        waktu: "Running out of time",
        waktuFound: (n: number) => `${n} minutes left. Extend, still before the next slot.`,
        plus: (n: number) => `+${n} Minutes`,
        extendFail: "It can't be extended any further.",
        asisten: "An assistant has to leave",
        asistenFound:
            "Record who covers in Assistant Attendance. A single group is handed over with Change Assistant on its panel.",
        seelabs: "A SeeLabs account can't see its group",
        seelabsFound: "SeeLabs only lists groups of shifts ticked in Input Jaga (2 shifts a day at most).",
        guide: "SeeLabs Guide",
        segar: "The page doesn't update by itself",
        segarFound: (live: boolean) =>
            live ? "Live relay connected." : "Live relay down. Data still refreshes every few seconds.",
        reload: "Reload the Data",
        kunci: "Answer keys show on the projector",
        kunciFound: (on: boolean) =>
            on ? "Show the Keys is on at this screen." : "Show the Keys is off at this screen.",
        hideKeys: "Hide Every Key",
        done: "Done.",
        stuck: "Still Stuck?",
        modulT: "Wrong module or class type",
        modulFound: (benar: number) =>
            benar
                ? `${benar} ${benar === 1 ? "blank is" : "blanks are"} already right, so the module can't change anymore; start a new session. The class type can still change before scores are sent.`
                : "Can change while no blank is right yet; wrong answers go with it. The class type can change before scores are sent.",
        gantiModul: "Change the Module",
        ubahKelas: "Change the Class Type",
        callDev: "Call the DEVs",
        callSent: "The DEVs were called. They see it on any page of the site.",
        callWait: (jam: string) => `Waiting for a DEV since ${jam}.`,
        callComing: (nama: string) => `${nama} is on the way to the lab.`,
        callCancel: "Cancel the Call",
        callNote: "Fill in the note below first if you like; it goes with the call.",
        note: "Note it in the session history",
        notePh: "Write what happened; the note goes to DEV too.",
        noteGo: "Note in the Class History",
        notedAt: (j: string) => `Noted in the class history ${j}.`,
        extendedBy: (n: number, j: string, oleh: string, end: string) =>
            `Extended by ${n} minutes at ${j} by ${oleh}. Ends ${end}.`,
        fail: "Not possible right now. Try again.",
        empty: "Nothing matches.",
    },
});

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
                              {
                                  label: h.net,
                                  run: () => void kirim(d.server.id, "diag.jaringan", {}, lang),
                              },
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
