/** Penilaian v2 (mockup 02): what the module picker and the TP overview say, from /api/tp/kelompok's answer. */
import type { Lang } from "../../lib/kelas";
import { bagiWib, isoWib, tambahHari } from "../../lib/tp";
import { hariJam } from "../tp/shared";
import { TPS } from "../tp/tpStrings";
import { PEN } from "./penilaianStrings";
import type { AnggotaTp, DataKelompok, KelompokTp, SesiNilai, SlotTp } from "./types";

type Mod = DataKelompok["modul"][number];

/** One module's button: its window state, what is left, and the tone of its number (warn: my files wait). */
export function moduleLine(m: Mod, lang: Lang): { state: string; detail: string; tone: "ok" | "warn" | "" } {
    const t = TPS[lang];
    if (!m.keadaan || !m.jendela) return { state: t.tanpaJendela, detail: "", tone: "" };
    const state = t.keadaan[m.keadaan];
    if (m.keadaan === "belum") return { state, detail: t.belumDibukaPada(hariJam(m.jendela.buka, lang)), tone: "" };
    if (m.keadaan === "buka") return { state, detail: t.tutupPada(hariJam(m.jendela.tutup, lang)), tone: "" };
    const h = m.hitung;
    if (!h || h.masuk === 0) return { state, detail: t.belumAdaKiriman, tone: "" };
    if (h.perluNilaiku > 0) return { state, detail: t.milikmuBelum(h.perluNilaiku), tone: "warn" };
    if (h.dinilai >= h.peserta) return { state, detail: t.semuaDinilai, tone: "ok" };
    return { state, detail: t.perluDinilai(h.masuk - h.dinilai), tone: "" };
}

/** The overview's kind and its stack bar: graded files, files waiting (mine among them) and no file, out of the class.
 *  Counted from the members' files: after the close, Praktikan without a file are marked empty (kosong), which
 *  hitung.dinilai counts as graded; the bar shows them as not handed in, as the mockup does. */
export function overviewOf(d: DataKelompok) {
    const { peserta, perluNilaiku } = d.hitung;
    const members = [...d.slot.flatMap((s) => s.kelompok.flatMap((g) => g.anggota)), ...d.tanpaKelompok].filter(
        (a) => !a.kecuali,
    );
    const handled = (a: { status: string }) => a.status === "nilai" || a.status === "kosong";
    const belum = members.filter((a) => !a.berkas).length;
    const dinilai = members.filter((a) => a.berkas && handled(a)).length;
    const menunggu = members.filter((a) => a.berkas && !handled(a)).length;
    const done = d.hitung.dinilai >= peserta;
    const kind =
        !d.keadaan || !d.jendela
            ? "none"
            : d.keadaan === "belum"
              ? "soon"
              : d.keadaan === "buka"
                ? "open"
                : done
                  ? "done"
                  : "closed";
    return { kind, dinilai, menunggu, milikku: perluNilaiku, belum, peserta } as const;
}

const DAY: Record<Lang, string> = { id: "hari", en: "d" };
const pad = (n: number) => String(n).padStart(2, "0");

/** The open window's "Ditutup dalam": "2 hari 20:08:05", only the clock under a day. */
export function countdown(ms: number, lang: Lang): string {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const d = Math.floor(s / 86400);
    const clock = `${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
    return d ? `${d} ${DAY[lang]} ${clock}` : clock;
}

/** A member as the cards and the status seg see them: a file waiting (on time or on an extension), late, graded, or none
 *  (a file marked empty after the close counts as none, "Belum Kumpul"). */
export type MemberState = "perlu" | "telat" | "done" | "belum";
export function memberState(a: AnggotaTp): MemberState {
    if (a.status === "kosong" || (!a.berkas && a.status !== "nilai")) return "belum";
    if (a.status === "nilai") return "done";
    return a.status === "telat" ? "telat" : "perlu";
}

/** The badge a member wears on the cards and in the grader: its tone and words ("TP 86" once graded). */
export function memberBadge(a: AnggotaTp, lang: Lang): { tone: "warn" | "danger" | "ok" | "muted"; text: string } {
    const t = TPS[lang];
    const st = memberState(a);
    if (st === "done") return { tone: "ok", text: PEN[lang].tpScore(a.total ?? 0) };
    return st === "perlu"
        ? { tone: "warn", text: t.fPerlu }
        : st === "telat"
          ? { tone: "danger", text: t.fTelat }
          : { tone: "muted", text: t.fBelum };
}

export type StatusFilter = "all" | MemberState;
export interface GroupFilter {
    scope: "mine" | "all";
    q: string;
    status: StatusFilter;
    /** A session tile's key (sessionKey), or null for every session. */
    sesi: string | null;
}

export const sessionKey = (s: { hari: number; slot: number }) => `${s.hari}-${s.slot}`;

/** "Perlu Dinilai" holds the late files too: they wait as well. */
const fitsStatus = (a: AnggotaTp, st: StatusFilter) => {
    const m = memberState(a);
    return st === "all" || m === st || (st === "perlu" && m === "telat");
};

export function memberFits(a: AnggotaTp, f: Pick<GroupFilter, "q" | "status">) {
    const q = f.q.trim().toLowerCase();
    return fitsStatus(a, f.status) && (!q || a.nama.toLowerCase().includes(q) || a.nim.includes(q));
}

const inScope = (slots: SlotTp[], f: Pick<GroupFilter, "scope" | "sesi">) =>
    slots
        .filter((s) => !f.sesi || sessionKey(s) === f.sesi)
        .map((slot) => ({
            slot,
            kelompok: slot.kelompok.filter((g) => f.scope === "all" || g.milikku),
        }));

/** The sessions and groups left after the filter bar, each group with the members it still shows; empty ones go. */
export function filterGroups(
    slots: SlotTp[],
    f: GroupFilter,
): { slot: SlotTp; groups: { g: KelompokTp; shown: AnggotaTp[] }[] }[] {
    return inScope(slots, f)
        .map(({ slot, kelompok }) => ({
            slot,
            groups: kelompok
                .map((g) => ({ g, shown: g.anggota.filter((a) => memberFits(a, f)) }))
                .filter((x) => x.shown.length),
        }))
        .filter((x) => x.groups.length);
}

/** The status seg's numbers: members in scope per status, whatever the search says (as the mockup). */
export function statusCounts(slots: SlotTp[], f: Pick<GroupFilter, "scope" | "sesi">): Record<StatusFilter, number> {
    const all = inScope(slots, f).flatMap((x) => x.kelompok.flatMap((g) => g.anggota));
    const n = (st: StatusFilter) => all.filter((a) => fitsStatus(a, st)).length;
    return {
        all: all.length,
        perlu: n("perlu"),
        telat: n("telat"),
        done: n("done"),
        belum: n("belum"),
    };
}

/** One tile per session: files in out of its Praktikan (excepted ones need none, so they are left out). */
export function sessionTiles(slots: SlotTp[]) {
    return slots.map((s) => {
        const members = s.kelompok.flatMap((g) => g.anggota).filter((a) => !a.kecuali);
        return {
            key: sessionKey(s),
            hari: s.hari,
            slot: s.slot,
            tanggal: s.tanggal,
            masuk: members.filter((a) => a.berkas > 0).length,
            total: members.length,
        };
    });
}

/** Beri Perpanjangan's quick ends (mockup 02): tomorrow 12:00, tomorrow 23:59, the day after 23:59, all WIB. */
export function extensionPresets(now: number) {
    const today = bagiWib(new Date(now).toISOString()).tanggal;
    return {
        tomorrowNoon: isoWib(tambahHari(today, 1), "12:00"),
        tomorrowEnd: isoWib(tambahHari(today, 1), "23:59"),
        dayAfterEnd: isoWib(tambahHari(today, 2), "23:59"),
    };
}

/** Siapa Sudah dan Belum: who has nothing in (no file, or marked as none) with their session, and how many are in. The
 *  excepted count in neither, as on every count of the page. */
export function whoLists(data: Pick<DataKelompok, "slot" | "tanpaKelompok">) {
    const all = [
        ...data.slot.flatMap((s) =>
            s.kelompok.flatMap((g) => g.anggota.map((a) => ({ a, hari: s.hari, slot: s.slot }))),
        ),
        ...data.tanpaKelompok.map((a) => ({ a, hari: null, slot: null })),
    ].filter((r) => !r.a.kecuali);
    const belum = all.filter((r) => memberState(r.a) === "belum");
    return { belum, sudah: all.length - belum.length };
}

/** Riwayat Pengumpulan: a row's delay in minutes, when it is that Praktikan's current file and it came in late. */
export function historyLate(
    row: { nim: string; jenis: string; dikirimPada: string | null },
    byNim: Map<string, Pick<AnggotaTp, "dikirimPada" | "telatMenit">>,
): number | null {
    const a = byNim.get(row.nim);
    if (row.jenis === "tarik" || !a || !row.dikirimPada || a.dikirimPada !== row.dikirimPada) return null;
    return a.telatMenit;
}

/** Histori Praktikum's tally tiles: sessions (and per module), groups by state, and the empty scores left in the ungraded. */
export function historyTally(sesi: SesiNilai[]) {
    const g = sesi.flatMap((s) => s.kelompok);
    const n = (st: string) => g.filter((x) => x.status === st).length;
    return {
        all: sesi.length,
        perModul: [1, 2, 3, 4].map((m) => sesi.filter((s) => s.modul === m).length),
        groups: g.length,
        sent: n("sent"),
        ready: n("ready"),
        todo: n("todo"),
        empty: g.reduce((a, x) => a + (x.status === "todo" ? x.anggota - x.lengkap : 0), 0),
    };
}

export type HistoryTallyKey = "all" | "sent" | "ready" | "todo";
export interface HistoryFilter {
    scope: "mine" | "lab";
    /** An assistant's code (Semua Sesi Lab only); "" for everyone. */
    who: string;
    /** Perlu Tindakan: a group is ready or not graded. */
    act: boolean;
    tally: HistoryTallyKey | null;
}

/** Histori Praktikum's sessions under the bar and the pressed tally tile (mockup 02's penilaian.js). */
export function filterHistory(sesi: SesiNilai[], f: HistoryFilter): SesiNilai[] {
    return sesi.filter(
        (s) =>
            (f.scope !== "lab" || !f.who || s.kelompok.some((g) => g.pemegang === f.who)) &&
            (!f.act || s.kelompok.some((g) => g.status !== "sent")) &&
            (!f.tally || f.tally === "all" || s.kelompok.some((g) => g.status === f.tally)),
    );
}
