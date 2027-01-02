/** Mode TOT, Riwayat: every finished practice session with its numbers and report; delete one, or all of them. */
import { useState } from "react";
import { href, tanggalPanjang } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { modulLabel } from "../../lib/labels";
import Badge from "../ui/Badge";
import Confirm from "../ui/Confirm";
import type { CTot } from "./data";
import { Paged } from "../ui/Pager";

export default function Riwayat({ c, lang }: { c: CTot; lang: Lang }) {
    const { d, k } = c;
    const [hapus, setHapus] = useState<number | "semua" | null>(null);
    const [busy, setBusy] = useState(false);
    const semua = hapus === "semua";
    async function ya() {
        setBusy(true);
        const ok = await c.kirim(semua ? { hapusRiwayat: true } : { hapusSesi: hapus }, (r) =>
            k.hapusDone(r.dihapus ?? 1),
        );
        setBusy(false);
        if (ok) setHapus(null);
    }
    return (
        <>
            <section className="card" aria-labelledby="tot-rw">
                <div className="card__head">
                    <div>
                        <h2 id="tot-rw">{k.lalTitle}</h2>
                        <p className="small">
                            {[k.lalHint, d.riwayat > d.lalu.length && k.lalMore(d.lalu.length, d.riwayat)]
                                .filter(Boolean)
                                .join(" ")}
                        </p>
                    </div>
                    {c.boleh && d.lalu.length > 0 && (
                        <button type="button" className="btn btn--danger" onClick={() => setHapus("semua")}>
                            {k.hapusAll}
                        </button>
                    )}
                </div>
                {d.lalu.length === 0 ? (
                    <p className="small">{k.lalNone}</p>
                ) : (
                    <Paged items={d.lalu} id="tot-riwayat" size={10} lang={lang}>
                        {(hal) => (
                            <ul className="tot17-hist">
                                {hal.map((x) => (
                                    <li key={x.id}>
                                        <Badge tone="muted">{modulLabel(x.modul, lang)}</Badge>
                                        <div>
                                            <b>
                                                {tanggalPanjang(x.tanggal, lang)} · {x.mulai}
                                            </b>
                                            {x.status === "batal" && <Badge tone="warn">{k.batal}</Badge>}
                                            <span className="small">
                                                {k.lalGroups(x.jumlahKelompok)} ·{" "}
                                                {k.lalRow(x.hadir, x.benar, x.tangkap)}
                                            </span>
                                        </div>
                                        <a className="btn btn--small" href={href(lang, `/reports?sesi=${x.id}`)}>
                                            {k.report}
                                        </a>
                                        {c.boleh && (
                                            <button
                                                type="button"
                                                className="btn btn--small btn--danger"
                                                aria-label={`${k.hapus}, ${modulLabel(x.modul, lang)}, ${tanggalPanjang(x.tanggal, lang)} ${x.mulai}`}
                                                onClick={() => setHapus(x.id)}
                                            >
                                                {k.hapus}
                                            </button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Paged>
                )}
            </section>
            {hapus !== null && (
                <Confirm
                    title={semua ? k.hapusAllTitle : k.hapusTitle}
                    body={semua ? k.hapusAllBody(d.riwayat) : k.hapusBody}
                    no={k.cancel}
                    yes={semua ? k.hapusAll : k.hapus}
                    danger
                    busy={busy}
                    lang={lang}
                    onNo={() => setHapus(null)}
                    onYes={() => void ya()}
                />
            )}
        </>
    );
}
