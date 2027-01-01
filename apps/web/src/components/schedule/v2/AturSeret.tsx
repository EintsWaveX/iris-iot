/** Atur dengan Seret: every running slot's seats at once. Pick a person and press a seat, press two seats to swap them, or drag; the list never empties. */
import { useState, type RefObject } from "react";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { postJson } from "../../../lib/app";
import { useTahanPergi } from "../../../lib/belum-simpan";
import { SLOT_MULAI } from "../../../lib/jadwal";
import type { Lang } from "../../../lib/kelas";
import { hariLabel, klpLabel, slotLabel, statusOrangLabel } from "../../../lib/labels";
import { pasanganSemester } from "../../../lib/penugasan-minggu";
import { gabungDaftar } from "../../../lib/slot-draf";
import { J, pesanJ } from "../strings";
import type { DataJadwal, JadwalRow } from "../types";
import { useDraf } from "./draf";
import { useJaga, type Jaga } from "./fokus";
import { JS } from "./jadwalStrings";
import { namaGrup, warna } from "./Kode";
import SaveBar from "../../v2/SaveBar";

interface Pegang {
    kode: string;
    /** The seat it was taken from: placing it swaps the two. */
    dari?: [id: number, g: number];
}

export default function AturSeret({
    lang,
    semester,
    data,
    aku,
    jaga,
    onUbah,
}: {
    lang: Lang;
    semester: string;
    data: DataJadwal;
    aku: string;
    jaga: RefObject<Jaga | null>;
    onUbah: () => void;
}) {
    const t = J[lang];
    const v = JS[lang].imp;
    const rows = data.jadwal.filter((j) => j.status !== "kosong").sort((a, b) => a.hari - b.hari || a.slot - b.slot);
    const tersimpan = (j: JadwalRow) => pasanganSemester(j.asisten, j.jumlahKelompok).map((k) => k ?? "");
    const {
        draf,
        isi: kursi,
        berubah,
        ubah,
        urungkan,
        buang,
    } = useDraf<string[]>(rows, tersimpan, (lama, d, baru) => gabungDaftar(tersimpan(lama), d, tersimpan(baru)));
    const [pegang, setPegang] = useState<Pegang | null>(null);
    const [atas, setAtas] = useState("");
    /** What the last press did, said in the save bar: a toast would cover its buttons on a phone. */
    const [kabar, setKabar] = useState("");
    const [busy, setBusy] = useState(false);
    useTahanPergi(berubah.length > 0);

    const judul = (j: JadwalRow) => `${hariLabel(j.hari, lang)} · ${slotLabel(j.slot)}`;
    const jumlah = (k: string) => rows.filter((j) => kursi(j).includes(k)).length;

    function taruh(p: Pegang, j: JadwalRow, g: number) {
        const [dj, dg] = p.dari ?? [];
        if (p.dari) setPegang(null); // someone from the list stays picked, to fill several seats
        if (dj === j.id && dg === g) return;
        const asal = rows.find((x) => x.id === dj);
        // Who sits there now, not who sat there when I picked the seat up: an undo or a colleague may have changed it.
        const kode = asal ? kursi(asal)[dg!] : p.kode;
        const lama = kursi(j)[g]!;
        if (!kode || lama === kode) return;
        const baru = { ...draf, [j.id]: kursi(j).map((k, i) => (i === g ? kode : k)) };
        if (asal) baru[asal.id] = (baru[asal.id] ?? kursi(asal)).map((k, i) => (i === dg ? lama : k));
        ubah(() => baru);
        setKabar(asal && lama ? t.imp.swapped(kode, lama) : t.imp.filled(kode, namaGrup(g + 1, lang)));
    }

    async function simpan(): Promise<boolean> {
        setBusy(true);
        let ok = 0;
        let dibuang = 0;
        let ditolak = "";
        const pjLepas: string[] = [];
        // One refused slot does not hold the others back.
        for (const j of berubah) {
            const r = await postJson<{ ok: boolean; kode?: string; pasanganDibuang?: number }>(
                "/api/session/schedule",
                { semester, hari: j.hari, slot: j.slot, ubah: { asisten: draf[j.id] } },
            ).catch((e: { kode?: string }) => ({ ok: false, kode: e.kode, pasanganDibuang: 0 }));
            if (!r.ok) {
                ditolak ||= `${judul(j)}: ${pesanJ(t, r.kode)}`;
                continue;
            }
            ok++;
            dibuang += r.pasanganDibuang ?? 0;
            if (j.pj && !draf[j.id]!.includes(j.pj.toUpperCase())) pjLepas.push(j.pj.toUpperCase());
        }
        setBusy(false);
        setKabar("");
        window.Toast?.show(
            ditolak ? `${v.half(ok, berubah.length - ok)} ${ditolak}` : t.imp.savedAll(ok),
            ditolak ? "danger" : "ok",
        );
        if (dibuang) window.Toast?.show(t.pm.dropped(dibuang), "warn");
        if (pjLepas.length) window.Toast?.show(v.pj(pjLepas), "warn");
        if (ok) onUbah();
        return !ditolak;
    }
    useJaga(jaga, berubah.length ? { body: v.leave, simpan } : null);

    if (!rows.length) return <p className="small">{t.imp.noSlots}</p>;
    /** What a seat or a chip does when it is dragged. */
    const seret = (p: Pegang) => ({
        draggable: true,
        onDragStart: (e: React.DragEvent) => {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", p.kode);
            setPegang(p);
        },
        onDragEnd: () => {
            setPegang(null);
            setAtas("");
        },
    });
    return (
        <div className="atur">
            <aside className="card atur__pool">
                <div className="card__head">
                    <h2>{t.imp.poolTitle}</h2>
                </div>
                <p className="small" aria-live="polite">
                    {pegang ? v.holding(pegang.kode) : v.pool}
                </p>
                <ul>
                    {data.asisten.map((a) => {
                        const k = a.kode.toUpperCase();
                        const mati = a.status !== "aktif";
                        const n = jumlah(k);
                        return (
                            <li key={a.nim}>
                                <button
                                    type="button"
                                    className="atur__o"
                                    aria-pressed={pegang?.kode === k && !pegang.dari}
                                    disabled={mati}
                                    onClick={() => setPegang(pegang?.kode === k && !pegang.dari ? null : { kode: k })}
                                    {...(mati ? {} : seret({ kode: k }))}
                                >
                                    <b className={k === aku ? "chip-a chip-a--me" : "chip-a"}>{k}</b>
                                    <span>{a.nama}</span>
                                    <span className={!mati && n >= 3 ? "small atur__banyak" : "small"}>
                                        {mati ? statusOrangLabel(a.status, lang) : v.slots(n)}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </aside>
            <div className="grid gap-3 tablet:grid-cols-2 wide:grid-cols-3">
                {rows.map((j) => (
                    <section key={j.id} className="atur__s" data-slot={`${j.hari}-${j.slot}`} aria-label={judul(j)}>
                        <span className="lbl">
                            {judul(j)} · {SLOT_MULAI[j.slot]}
                        </span>
                        <ol>
                            {kursi(j).map((k, g) => {
                                const id = `${j.id}:${g}`;
                                const klp = klpLabel(data.klp?.[`${j.hari}-${j.slot}`]?.[String(g + 1)]);
                                const ini = pegang?.dari?.[0] === j.id && pegang.dari[1] === g;
                                return (
                                    <li key={g} style={warna(g + 1)}>
                                        <span className="ac">
                                            <i />
                                            {g + 1}
                                        </span>
                                        <button
                                            type="button"
                                            className="kursi"
                                            aria-label={`${namaGrup(g + 1, lang)}: ${k || t.imp.emptySeat}`}
                                            aria-pressed={ini}
                                            data-changed={(draf[j.id] && k !== tersimpan(j)[g]) || undefined}
                                            data-over={atas === id || undefined}
                                            onClick={() =>
                                                pegang
                                                    ? taruh(pegang, j, g)
                                                    : k && setPegang({ kode: k, dari: [j.id, g] })
                                            }
                                            onDragOver={(e) => {
                                                if (!pegang) return;
                                                e.preventDefault();
                                                if (atas !== id) setAtas(id);
                                            }}
                                            onDragLeave={() => setAtas("")}
                                            onDrop={(e) => {
                                                e.preventDefault();
                                                if (pegang) taruh(pegang, j, g);
                                            }}
                                            {...(k ? seret({ kode: k, dari: [j.id, g] }) : {})}
                                        >
                                            <span>{k || t.imp.emptySeat}</span>
                                            {klp && <span className="small">{klp}</span>}
                                        </button>
                                    </li>
                                );
                            })}
                        </ol>
                    </section>
                ))}
            </div>
            {berubah.length > 0 && (
                <SaveBar
                    busy={busy}
                    acts={
                        <button
                            type="button"
                            className="btn"
                            disabled={busy}
                            onClick={() => {
                                urungkan();
                                setPegang(null);
                                setKabar("");
                            }}
                        >
                            <ArrowCounterClockwiseIcon aria-hidden="true" />
                            {t.imp.undo}
                        </button>
                    }
                    discard={t.discard}
                    onDiscard={() => {
                        buang();
                        setPegang(null);
                        setKabar("");
                    }}
                    save={t.save}
                    onSave={() => void simpan()}
                >
                    <b>{t.pm.changes(berubah.length)}</b> <span className="small">{kabar || JS[lang].pm.unsaved}</span>
                </SaveBar>
            )}
        </div>
    );
}
