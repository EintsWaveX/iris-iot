/** Who sits where on the committee: pick somebody, then press the button in their division. No dragging, so it is the same on a phone and with the keyboard. */
import { useEffect, useRef, useState } from "react";
import { LockSimpleIcon, MagnifyingGlassIcon, StarIcon, XIcon } from "@phosphor-icons/react";
import { hakPenuh } from "../../../../lib/rights";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import { useRecOrang } from "../../../../lib/recruitment/practice-client";
import type {
    CommitteeDivision,
    CommitteeResponse,
    RecRights,
    SeatResponse,
    SeatRow,
} from "../../../../lib/recruitment/types";
import Confirm from "../../../ui/Confirm";
import { bilang } from "../jadwal/bantu";
import { PN } from "../panelStrings";
import { PK, type Kotak } from "./panitiaKata";

const KOTAK: Kotak[] = ["inti", "acara", "akademik", "logistik", "admin", "pdd"];
const kotakDari = (d: CommitteeDivision): Kotak => (d === "ketua" || d === "wakil" ? "inti" : d);
type Orang = { nim: string; nama: string; kode: string };

export default function Divisi({
    lang,
    rights,
    data,
    refresh,
}: {
    lang: Lang;
    rights: RecRights | null;
    data: CommitteeResponse;
    refresh(): void;
}) {
    const t = PK[lang].divisi,
        nama = PN[lang].division;
    const me = useRecOrang();
    // What a change answered stands until the list itself is read again.
    const [jawab, setJawab] = useState<SeatRow[] | null>(null);
    useEffect(() => setJawab(null), [data]);
    const seats = jawab ?? data.seats;
    const duduk = new Map(seats.map((s) => [s.nim, s]));
    const kolam = (data.pool ?? []).filter((a) => !duduk.has(a.nim));
    const atur = !!rights && (rights.board || rights.seatKetua);
    const boleh = (d: CommitteeDivision) => (d === "ketua" ? rights?.seatKetua : rights?.board) === true;

    const [q, setQ] = useState("");
    const [pilih, setPilih] = useState<string | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const [tanya, setTanya] = useState<{ jenis: "lepas" | "pindah"; ya(): void } | null>(null);
    const terpilih = pilih ? (duduk.get(pilih) ?? kolam.find((a) => a.nim === pilih)) : undefined;
    const dari = pilih ? duduk.get(pilih)?.division : undefined;
    const cari = q.trim().toLowerCase();
    const tampil = kolam.filter((a) => !cari || `${a.nama} ${a.kode}`.toLowerCase().includes(cari));

    // The button that was pressed is gone afterwards: the focus goes along with the person.
    const ikut = useRef<string | null>(null);
    useEffect(() => {
        if (!ikut.current) return;
        document.getElementById(`orang-${ikut.current}`)?.focus();
        ikut.current = null;
    }, [jawab]);
    useEffect(() => {
        if (!pilih) return;
        const esc = (e: KeyboardEvent) => e.key === "Escape" && setPilih(null);
        window.addEventListener("keydown", esc);
        return () => window.removeEventListener("keydown", esc);
    }, [pilih]);

    async function kirim(aksi: "seat" | "unseat", body: Record<string, unknown> & { nim: string }): Promise<boolean> {
        setSibuk(true);
        const r = await recPost<SeatResponse>(aksi, body);
        setSibuk(false);
        if (isFail(r)) {
            bilang(t.galat[String(r.kode)] ?? t.galat.lain!, "danger");
            refresh();
            return false;
        }
        ikut.current = body.nim;
        setJawab(r.seats);
        setPilih(null);
        refresh();
        return true;
    }
    /** Puts a seat back as it was, from where the change left it. */
    const kembali = (o: Orang, lama: SeatRow | undefined, kini: CommitteeDivision | null) => () =>
        void (lama
            ? kirim("seat", {
                  nim: o.nim,
                  division: lama.division,
                  isKoor: lama.isKoor,
                  title: lama.title,
                  dari: kini,
              })
            : kirim("unseat", { nim: o.nim, dari: kini }));
    /** One's own seat carries one's own rights, unless they come from the lab itself. */
    const sendiri = (nim: string, jenis: "lepas" | "pindah", ya: () => void) =>
        nim === me?.nim &&
        duduk.has(nim) &&
        !hakPenuh({ tier: me.tier ?? "biasa", badges: me.badges ?? [] } as Parameters<typeof hakPenuh>[0])
            ? setTanya({ jenis, ya })
            : ya();

    const taruh = (o: Orang, d: CommitteeDivision) => {
        const lama = duduk.get(o.nim);
        sendiri(o.nim, "pindah", async () => {
            if (!(await kirim("seat", { nim: o.nim, division: d, dari: lama?.division ?? null }))) return;
            bilang(
                (kotakDari(d) === "inti" ? t.jadi : lama ? t.pindah : t.masuk)(o.nama, nama[d]),
                "ok",
                kembali(o, lama, d),
            );
        });
    };
    const lepas = (s: SeatRow) =>
        sendiri(s.nim, "lepas", async () => {
            if (await kirim("unseat", { nim: s.nim, dari: s.division }))
                bilang(t.dilepas(s.nama), "ok", kembali(s, s, null));
        });
    async function bintang(s: SeatRow) {
        const dulu = seats.find((x) => x.division === s.division && x.isKoor) ?? s;
        if (
            !(await kirim("seat", {
                nim: s.nim,
                division: s.division,
                isKoor: !s.isKoor,
                dari: s.division,
            }))
        )
            return;
        // Back to whoever had the star, or to nobody.
        const balik = () =>
            void kirim("seat", {
                nim: dulu.nim,
                division: s.division,
                isKoor: dulu.isKoor,
                dari: s.division,
            });
        bilang(s.isKoor ? t.bukanKoor(s.nama) : t.koor(s.nama, nama[s.division]), "ok", balik);
    }

    const tombol = (d: CommitteeDivision, teks: string) =>
        terpilih &&
        boleh(d) &&
        dari !== d && (
            <button
                key={d}
                type="button"
                className="btn btn--small"
                data-taruh=""
                disabled={sibuk}
                aria-label={t.ke(teks, terpilih.nama, nama[d])}
                onClick={() => taruh(terpilih, d)}
            >
                {teks}
            </button>
        );

    const kartu = (s: SeatRow) => {
        const bisa = atur && boleh(s.division);
        const ket = [kotakDari(s.division) === "inti" ? nama[s.division] : s.isKoor && PN[lang].koor, s.title]
            .filter(Boolean)
            .join(" · ");
        const dalam = (
            <>
                <span className="chip-a">{s.kode}</span>
                <span>
                    <b>{s.nama}</b>
                    {ket && <small>{ket}</small>}
                </span>
            </>
        );
        return (
            <li key={s.nim}>
                {bisa ? (
                    <button
                        type="button"
                        id={`orang-${s.nim}`}
                        className="pan-dvorang"
                        aria-pressed={pilih === s.nim}
                        onClick={() => setPilih(pilih === s.nim ? null : s.nim)}
                    >
                        {dalam}
                    </button>
                ) : (
                    <span id={`orang-${s.nim}`} className="pan-dvorang">
                        {dalam}
                    </span>
                )}
                {bisa && kotakDari(s.division) !== "inti" && (
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        data-bintang=""
                        aria-pressed={s.isKoor}
                        aria-label={s.isKoor ? t.cabutBintang(s.nama) : t.bintang(s.nama)}
                        title={s.isKoor ? t.cabutBintang(s.nama) : t.bintang(s.nama)}
                        disabled={sibuk}
                        onClick={() => void bintang(s)}
                    >
                        <StarIcon weight={s.isKoor ? "fill" : "regular"} aria-hidden="true" />
                    </button>
                )}
                {bisa && (
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        data-lepas=""
                        aria-label={t.lepas(s.nama)}
                        title={t.lepas(s.nama)}
                        disabled={sibuk}
                        onClick={() => lepas(s)}
                    >
                        <XIcon aria-hidden="true" />
                    </button>
                )}
            </li>
        );
    };

    return (
        <>
            <p className="small">{atur ? t.lede : t.baca}</p>
            <div className="pan-dvdua" data-kolam={atur || undefined}>
                <div className="pan-dvkotak">
                    {KOTAK.map((k) => {
                        const isi = seats
                            .filter((s) => kotakDari(s.division) === k)
                            .sort(
                                (a, b) =>
                                    Number(b.division === "ketua") - Number(a.division === "ketua") ||
                                    Number(b.isKoor) - Number(a.isKoor),
                            );
                        const judul = k === "inti" ? PN[lang].inti : nama[k];
                        return (
                            <section key={k} className="card" data-div={k} aria-labelledby={`dv-${k}`}>
                                <div className="card__head">
                                    <h2 id={`dv-${k}`}>
                                        {judul} <span className="n">{isi.length}</span>
                                    </h2>
                                    <p className="small">{t.tugas[k]}</p>
                                </div>
                                {isi.length ? (
                                    <ul>{isi.map(kartu)}</ul>
                                ) : (
                                    <p className="small" data-kosong="">
                                        {t.kosong}
                                    </p>
                                )}
                                {k === "inti" && atur && !rights.seatKetua && (
                                    <p className="small pan-dvkunci" data-kunci="">
                                        <LockSimpleIcon aria-hidden="true" />
                                        <span>{t.kunci}</span>
                                    </p>
                                )}
                                {terpilih && (
                                    <div className="acts">
                                        {k === "inti" ? (
                                            <>
                                                {!seats.some((s) => s.division === "ketua") &&
                                                    tombol("ketua", t.jadiKetua)}
                                                {tombol("wakil", t.jadiWakil)}
                                            </>
                                        ) : (
                                            tombol(k, dari ? t.pindahSini : t.tambah)
                                        )}
                                    </div>
                                )}
                            </section>
                        );
                    })}
                </div>
                {atur && (
                    <section className="card pan-dvpool" aria-labelledby="dv-kolam">
                        <div className="card__head">
                            <h2 id="dv-kolam">
                                {t.kolam} <span className="n">{kolam.length}</span>
                            </h2>
                        </div>
                        {kolam.length > 0 && (
                            <label className="field">
                                <MagnifyingGlassIcon aria-hidden="true" />
                                <input
                                    type="search"
                                    placeholder={t.cari}
                                    aria-label={t.cari}
                                    value={q}
                                    onChange={(e) => setQ(e.target.value)}
                                />
                            </label>
                        )}
                        {tampil.length ? (
                            <ul>
                                {tampil.map((a) => (
                                    <li key={a.nim}>
                                        <button
                                            type="button"
                                            id={`orang-${a.nim}`}
                                            className="pan-dvorang"
                                            aria-pressed={pilih === a.nim}
                                            onClick={() => setPilih(pilih === a.nim ? null : a.nim)}
                                        >
                                            <span className="chip-a">{a.kode}</span>
                                            <span>
                                                <b>{a.nama}</b>
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="small" data-kosong="">
                                {kolam.length ? t.takAda : t.semuaDuduk}
                            </p>
                        )}
                    </section>
                )}
            </div>
            {terpilih && (
                <div className="savebar" role="status">
                    <span>
                        <b>{terpilih.nama}</b> <span className="small">{t.terpilih}</span>
                    </span>
                    <button type="button" className="btn" onClick={() => setPilih(null)}>
                        {PK[lang].batal}
                    </button>
                </div>
            )}
            {tanya && (
                <Confirm
                    lang={lang}
                    title={t.sendiri[tanya.jenis][0]!}
                    body={t.sendiri[tanya.jenis][1]!}
                    no={PK[lang].batal}
                    yes={t.sendiri[tanya.jenis][2]!}
                    danger
                    onNo={() => setTanya(null)}
                    onYes={() => {
                        setTanya(null);
                        tanya.ya();
                    }}
                />
            )}
        </>
    );
}
