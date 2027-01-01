/** Impor: holds the team against the module data (the handbook). Nothing different is a toast; otherwise each difference is chosen, then applied. */
import { useState, type ReactNode } from "react";
import { FileXlsIcon } from "@phosphor-icons/react";
import { HttpError, postJson } from "../../lib/app";
import Dialog from "../v2/Dialog";
import { API, type Ctx } from "./data";
import Switch from "../v2/Switch";

interface Orang {
    nim: string;
    nama: string;
    kode: string;
}
interface Laporan {
    total: number;
    baru: (Orang & { jabatan: string })[];
    ubah: {
        nim: string;
        kode: string;
        sekarang: string;
        nama?: [string, string];
        kodeBaru?: [string, string];
    }[];
    bentrok: (Orang & { dipakai: string })[];
    diluar: Orang[];
}

export default function Impor({ c }: { c: Ctx }) {
    const { t, lang, w } = c;
    const [busy, setBusy] = useState(false);
    const [lap, setLap] = useState<Laporan | null>(null);
    /** Everyone offered is chosen until switched off. */
    const [tanpa, setTanpa] = useState<ReadonlySet<string>>(new Set());
    const pilihan = lap ? [...lap.baru, ...lap.ubah].map((x) => x.nim).filter((nim) => !tanpa.has(nim)) : [];

    async function minta(terapkan?: string[]) {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string } & Laporan>(API, {
            aksi: "impor",
            ...(terapkan && { terapkan }),
        }).catch((e: unknown) => ({
            ok: false as const,
            kode: e instanceof HttpError ? e.kode : undefined,
        }));
        setBusy(false);
        if (!("total" in r)) return window.Toast?.show(t.err[r.kode ?? ""] ?? t.err.gagal!, "danger");
        if (terapkan) {
            window.Toast?.show(t.imporSelesai(r.baru.length, r.ubah.length), "ok");
            setLap(null);
            c.muat();
        } else if (!r.baru.length && !r.ubah.length && !r.bentrok.length)
            window.Toast?.show(t.imporSama(r.total, r.diluar.length), "ok");
        else {
            setTanpa(new Set());
            setLap(r);
        }
    }

    const kelompok = (judul: string, n: number, hint: string | null, isi: ReactNode) =>
        n > 0 && (
            <section className="ed__sec">
                <h3 className="h3">
                    {judul} <span className="n">{n}</span>
                </h3>
                {hint && <p className="small">{hint}</p>}
                <ul className="org-hak">{isi}</ul>
            </section>
        );
    const saklar = (nim: string, nama: string, kode: string, sub: string) => (
        <li key={nim}>
            <Switch
                checked={!tanpa.has(nim)}
                onChange={(on) => {
                    const x = new Set(tanpa);
                    if (on) x.delete(nim);
                    else x.add(nim);
                    setTanpa(x);
                }}
                end
            >
                <span>
                    <b>
                        {nama} <span className="mono">{kode}</span>
                    </b>
                    <span className="small">{sub}</span>
                </span>
            </Switch>
        </li>
    );
    const tetap = (o: Orang, sub?: string) => (
        <li key={o.nim}>
            <b>
                {o.nama} <span className="mono">{o.kode}</span>
            </b>
            {sub && <p className="small">{sub}</p>}
        </li>
    );

    return (
        <>
            <button
                type="button"
                className="btn"
                disabled={busy}
                aria-busy={busy || undefined}
                onClick={() => void minta()}
            >
                <FileXlsIcon aria-hidden="true" />
                {t.impor}
            </button>
            {lap && (
                <Dialog
                    open
                    onClose={() => setLap(null)}
                    title={t.imporTitle}
                    sub={t.imporLede(lap.total)}
                    size="wide"
                    lang={lang}
                    actions={
                        <>
                            <button type="button" className="btn" onClick={() => setLap(null)}>
                                {t.cancel}
                            </button>
                            {lap.baru.length + lap.ubah.length > 0 && (
                                <button
                                    type="button"
                                    className="btn btn--primary"
                                    disabled={busy || !pilihan.length}
                                    aria-busy={busy || undefined}
                                    onClick={() => void minta(pilihan)}
                                >
                                    {t.imporN(pilihan.length)}
                                </button>
                            )}
                        </>
                    }
                >
                    {kelompok(
                        t.imporBaru,
                        lap.baru.length,
                        null,
                        lap.baru.map((x) => saklar(x.nim, x.nama, x.kode, x.jabatan)),
                    )}
                    {kelompok(
                        t.imporUbah,
                        lap.ubah.length,
                        null,
                        lap.ubah.map((x) =>
                            saklar(
                                x.nim,
                                x.sekarang,
                                x.kode,
                                [x.nama && t.imporNama(...x.nama), x.kodeBaru && t.imporKode(...x.kodeBaru)]
                                    .filter(Boolean)
                                    .join(". "),
                            ),
                        ),
                    )}
                    {kelompok(
                        t.imporBentrok,
                        lap.bentrok.length,
                        t.imporBentrokHint,
                        lap.bentrok.map((x) => tetap(x, t.imporDipakai(x.kode, w.who(x.dipakai)))),
                    )}
                    {kelompok(
                        t.imporLuar,
                        lap.diluar.length,
                        t.imporLuarHint,
                        lap.diluar.map((x) => tetap(x)),
                    )}
                </Dialog>
            )}
        </>
    );
}
