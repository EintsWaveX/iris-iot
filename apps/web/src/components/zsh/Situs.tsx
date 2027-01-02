/** ZSH's Situs tab: what every visitor meets. Maintenance, one announcement, and parts of the site that are closed, each until
 *  its time or until the owner ends it (lib/site-state.ts). */

// ===== Imports =====
import { useState } from "react";
import { jamServer } from "../../lib/clock";
import {
    PARTS,
    runningMaintenance,
    whenWords,
    type Announcement,
    type ClosedParts,
    type Maintenance,
    type PartId,
    type SiteState,
} from "../../lib/site-state";
import Badge from "../ui/Badge";
import DateInput from "../ui/DateInput";
import Dialog from "../ui/Dialog";
import Field from "../ui/Field";
import HoldButton from "../ui/HoldButton";
import { dariIsian, keIsian, useBerkala, usePanel } from "./zsh";

// ===== Types =====
/** Sends one change and says so; true when it was taken. */
type Kirim = (aksi: string, isi: Record<string, unknown>, ok: string) => Promise<boolean>;

// ===== Constants =====
const PESAN_AWAL = "IRIS sedang diperbarui sebentar.";
const MENIT = 60_000;
const SEBENTAR: [number, string][] = [
    [15, "+15 menit"],
    [30, "+30 menit"],
    [60, "+1 jam"],
];
const SEHARI: [number, string][] = [
    [60, "+1 jam"],
    [24 * 60, "+1 hari"],
    [7 * 24 * 60, "+1 minggu"],
];
const UNTUK = { semua: "Semua Orang", asisten: "Asisten", praktikan: "Praktikan" };
const NADA = { info: "Info", warn: "Peringatan" };

// ===== Helpers =====
const jam = (ms: number) => whenWords(ms, jamServer(), "id");

/** A moment to pick; the buttons add to it, or while it is empty to the start or to now. */
function Sampai(p: {
    label: string;
    hint?: string;
    nilai: string;
    mulai?: number | null;
    tambah: [number, string][];
    onUbah(v: string): void;
}) {
    return (
        <div className="grid gap-2">
            <Field label={p.label} hint={p.hint}>
                <DateInput type="datetime-local" value={p.nilai} onChange={p.onUbah} />
            </Field>
            <div className="flex flex-wrap gap-2">
                {p.tambah.map(([menit, nama]) => (
                    <button
                        key={menit}
                        type="button"
                        className="btn btn--small"
                        onClick={() =>
                            p.onUbah(keIsian(Math.max(dariIsian(p.nilai) ?? p.mulai ?? 0, jamServer()) + menit * MENIT))
                        }
                    >
                        {nama}
                    </button>
                ))}
            </div>
        </div>
    );
}

function Pilihan<T extends string>(p: { label: string; isi: Record<T, string>; nilai: T; onUbah(v: T): void }) {
    return (
        <div className="seg" role="group" aria-label={p.label}>
            {(Object.entries(p.isi) as [T, string][]).map(([id, nama]) => (
                <button key={id} type="button" aria-pressed={p.nilai === id} onClick={() => p.onUbah(id)}>
                    {nama}
                </button>
            ))}
        </div>
    );
}

// ===== Cards =====
function Perawatan({ kini, sibuk, kirim }: { kini: Maintenance | null; sibuk: boolean; kirim: Kirim }) {
    const { tahan } = usePanel();
    const jalan = !!kini && (kini.from ?? 0) <= jamServer();
    const awal = {
        pesan: kini?.message || PESAN_AWAL,
        mulai: jalan ? "" : keIsian(kini?.from ?? null),
        sampai: keIsian(kini?.until ?? null),
    };
    const [d, setD] = useState(awal);
    const sama = JSON.stringify(d) === JSON.stringify(awal);
    const [mulai, sampai] = [dariIsian(d.mulai), dariIsian(d.sampai)];

    async function nyalakan() {
        const kapan = mulai === null ? "dalam beberapa detik" : `mulai ${jam(mulai)}`;
        const selesai = sampai === null ? "sampai Anda mengakhirinya" : `sampai ${jam(sampai)}`;
        const ya =
            jalan ||
            (await tahan({
                judul: mulai === null ? "Nyalakan Mode Perawatan?" : "Jadwalkan Perawatan?",
                isi: `Semua orang selain ZSH hanya melihat pesan ini, ${kapan}, ${selesai}, juga yang sedang praktikum. Halaman yang sudah terbuka ikut tertutup.`,
                sql: d.pesan,
                tombol: mulai === null ? "Tahan untuk Nyalakan" : "Tahan untuk Jadwalkan",
            }));
        if (!ya) return;
        const ok = jalan ? "Perawatan diubah." : mulai === null ? "Mode Perawatan nyala." : "Perawatan dijadwalkan.";
        await kirim("perawatan", { nyala: true, pesan: d.pesan, mulai, sampai }, ok);
    }
    return (
        <section className="card">
            <div className="card__head">
                <div>
                    <h2>Mode Perawatan</h2>
                    <p className="small">
                        Semua orang selain ZSH melihat pesan ini, dan tidak ada yang bisa mengubah data.
                    </p>
                </div>
                <Badge tone={jalan ? "warn" : kini ? "accent" : "muted"}>
                    {jalan ? "Nyala" : kini ? "Dijadwalkan" : "Mati"}
                </Badge>
            </div>
            {kini && (
                <p role="status">
                    {!jalan && <>Mulai {jam(kini.from!)}. Pengunjung sudah melihat pemberitahuannya. </>}
                    {kini.until ? `Selesai sendiri ${jam(kini.until)}.` : "Berjalan sampai Anda mengakhirinya."}
                </p>
            )}
            <Field label="Pesan">
                <textarea
                    rows={2}
                    value={d.pesan}
                    maxLength={300}
                    onChange={(e) => setD({ ...d, pesan: e.target.value })}
                />
            </Field>
            {!jalan && (
                <Field label="Mulai" hint="Kosong: sekarang.">
                    <DateInput type="datetime-local" value={d.mulai} onChange={(v) => setD({ ...d, mulai: v })} />
                </Field>
            )}
            <Sampai
                label="Selesai"
                hint="Kosong: sampai Anda mengakhirinya."
                nilai={d.sampai}
                mulai={mulai}
                tambah={SEBENTAR}
                onUbah={(v) => setD({ ...d, sampai: v })}
            />
            <div className="acts">
                <button
                    type="button"
                    className={kini ? "btn" : "btn btn--primary"}
                    disabled={sibuk || (!!kini && sama)}
                    onClick={() => void nyalakan()}
                >
                    {kini ? "Simpan Perubahan" : mulai === null ? "Nyalakan Sekarang" : "Jadwalkan"}
                </button>
                {kini && (
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={sibuk}
                        onClick={() =>
                            void kirim(
                                "perawatan",
                                { nyala: false, pesan: kini.message },
                                jalan ? "Mode Perawatan mati." : "Jadwal dibatalkan.",
                            )
                        }
                    >
                        {jalan ? "Akhiri Sekarang" : "Batalkan Jadwal"}
                    </button>
                )}
            </div>
            {jalan && (
                <p className="small">
                    Anda tetap melihat situs karena ZSH terbuka di peramban ini. Di jendela samaran tampil seperti bagi
                    orang lain. Kalau panel terkunci, buka kuncinya di /zsh.
                </p>
            )}
        </section>
    );
}

function Pengumuman({ kini, sibuk, kirim }: { kini: Announcement | null; sibuk: boolean; kirim: Kirim }) {
    const awal = {
        id: kini?.text.id ?? "",
        en: kini?.text.en ?? "",
        nada: kini?.tone ?? "info",
        untuk: kini?.audience ?? "semua",
        sampai: keIsian(kini?.until ?? null),
    };
    const [d, setD] = useState(awal);
    return (
        <section className="card">
            <div className="card__head">
                <div>
                    <h2>Pengumuman</h2>
                    <p className="small">Satu baris di bawah kepala setiap halaman. Pembaca bisa menyingkirkannya.</p>
                </div>
                <Badge tone={kini ? "accent" : "muted"}>{kini ? "Tampil" : "Tidak ada"}</Badge>
            </div>
            <Field label="Teks">
                <textarea rows={2} value={d.id} maxLength={200} onChange={(e) => setD({ ...d, id: e.target.value })} />
            </Field>
            <Field label="Teks bahasa Inggris" hint="Kosong: yang Indonesia juga dipakai di halaman Inggris.">
                <textarea rows={2} value={d.en} maxLength={200} onChange={(e) => setD({ ...d, en: e.target.value })} />
            </Field>
            <div className="flex flex-wrap gap-3">
                <Pilihan label="Untuk" isi={UNTUK} nilai={d.untuk} onUbah={(untuk) => setD({ ...d, untuk })} />
                <Pilihan label="Nada" isi={NADA} nilai={d.nada} onUbah={(nada) => setD({ ...d, nada })} />
            </div>
            <Sampai label="Tampil sampai" nilai={d.sampai} tambah={SEHARI} onUbah={(v) => setD({ ...d, sampai: v })} />
            <div className="acts">
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={sibuk || !d.id.trim() || !d.sampai || JSON.stringify(d) === JSON.stringify(awal)}
                    onClick={() =>
                        void kirim(
                            "pengumuman",
                            { ...d, sampai: dariIsian(d.sampai) },
                            "Pengumuman tampil di semua halaman.",
                        )
                    }
                >
                    {kini ? "Ganti" : "Tampilkan"}
                </button>
                {kini && (
                    <button
                        type="button"
                        className="btn"
                        disabled={sibuk}
                        onClick={() => void kirim("pengumuman", {}, "Pengumuman diakhiri.")}
                    >
                        Akhiri
                    </button>
                )}
            </div>
        </section>
    );
}

function Bagian({ tutup, sibuk, kirim }: { tutup: ClosedParts; sibuk: boolean; kirim: Kirim }) {
    const [pilih, setPilih] = useState<PartId | null>(null);
    const [sampai, setSampai] = useState("");
    const akhir = dariIsian(sampai);
    return (
        <section className="card">
            <div className="card__head">
                <div>
                    <h2>Bagian Situs</h2>
                    <p className="small">
                        Tutup satu bagian saja. Yang lain tetap jalan, dan ZSH tetap melihat semuanya.
                    </p>
                </div>
            </div>
            <ul className="zsh__list">
                {(Object.keys(PARTS) as PartId[]).map((id) => (
                    <li key={id}>
                        <span className="flex-1 min-w-0">
                            <b>{PARTS[id].name.id}</b> <span className="small">{PARTS[id].what}</span>
                            {id in tutup && (
                                <span className="block text-warn">
                                    Ditutup {tutup[id] ? `sampai ${jam(tutup[id])}` : "sampai Anda membukanya"}
                                </span>
                            )}
                        </span>
                        <button
                            type="button"
                            className="btn btn--small"
                            disabled={sibuk}
                            aria-label={`${id in tutup ? "Buka" : "Tutup"} ${PARTS[id].name.id}`}
                            onClick={() => {
                                if (id in tutup)
                                    return void kirim(
                                        "bagian",
                                        { nama: id, tutup: false },
                                        `${PARTS[id].name.id} dibuka.`,
                                    );
                                setSampai("");
                                setPilih(id);
                            }}
                        >
                            {id in tutup ? "Buka" : "Tutup"}
                        </button>
                    </li>
                ))}
            </ul>
            <Dialog
                open={!!pilih}
                onClose={() => setPilih(null)}
                title={`Tutup ${pilih ? PARTS[pilih].name.id : ""}?`}
                sub={pilih ? `${PARTS[pilih].what} Halaman yang sedang terbuka ikut tertutup.` : undefined}
                actions={
                    <HoldButton
                        label="Tahan untuk Tutup"
                        onHeld={() => {
                            const nama = pilih!;
                            setPilih(null);
                            void kirim(
                                "bagian",
                                { nama, tutup: true, sampai: akhir },
                                `${PARTS[nama].name.id} ditutup.`,
                            );
                        }}
                    />
                }
            >
                <Sampai
                    label="Buka lagi"
                    hint="Kosong: sampai Anda membukanya."
                    nilai={sampai}
                    tambah={SEBENTAR}
                    onUbah={setSampai}
                />
            </Dialog>
        </section>
    );
}

// ===== Component =====
export default function Situs() {
    const { z, kabar, rawat } = usePanel();
    const [s, setS] = useState<SiteState | null>(null);
    const [sibuk, setSibuk] = useState(false);

    async function muat() {
        const r = await z<{ situs: SiteState }>("situs", { diam: true });
        if (!r.ok) return;
        setS(r.situs);
        rawat(runningMaintenance(r.situs, jamServer()) !== null);
    }
    useBerkala(() => void muat(), 15_000);
    const kirim: Kirim = async (aksi, isi, ok) => {
        setSibuk(true);
        const r = await z(aksi, isi);
        if (r.ok) kabar(ok);
        await muat();
        setSibuk(false);
        return r.ok;
    };

    if (!s) return <p className="small">Memuat…</p>;
    // A card starts over from what the server holds as soon as that is something else (saved, or ended by itself).
    const kunci = (x: unknown) => JSON.stringify(x);
    return (
        <div className="zsh__cols">
            <Perawatan
                key={`p${kunci(s.maintenance)}${runningMaintenance(s, jamServer()) !== null}`}
                kini={s.maintenance}
                sibuk={sibuk}
                kirim={kirim}
            />
            <Pengumuman key={`a${kunci(s.announcement)}`} kini={s.announcement} sibuk={sibuk} kirim={kirim} />
            <Bagian tutup={s.closed} sibuk={sibuk} kirim={kirim} />
        </div>
    );
}
