/** What was changed about one person, each audit line as a sentence, newest first. */
import { getJson, jamMenit } from "../../lib/app";
import { STATUS_ORANG, type StatusOrang } from "../../lib/rights";
import { usePoll } from "../../lib/hooks";
import { statusOrangLabel } from "../../lib/labels";
import Beberapa from "../ui/Beberapa";
import { API, namaJabatan, tglWib, type Ctx } from "./data";

interface Baris {
    id: number;
    pada: string;
    aktorNim: string;
    aksi: string;
    detail: string | null;
}

function kalimat(j: Baris, { t, lang, w }: Ctx): string {
    let d: Record<string, unknown> = {};
    try {
        d = JSON.parse(j.detail ?? "{}") as Record<string, unknown>;
    } catch {
        /* an unreadable detail still shows who and when */
    }
    const oleh = w.who(j.aktorNim);
    if (j.aksi === "tim_tambah") return t.j.added(oleh);
    if (j.aksi === "sandi_direset") return t.j.by(t.j.sandiReset, oleh);
    if (j.aksi === "tim_impor") return d.baru ? t.j.imported : t.j.importUpd(oleh);
    if (j.aksi === "tim_serah_terima")
        return t.j.by(
            t.j.serah(
                namaJabatan(d.kategori, lang),
                w.who(String(d.dari ?? "")),
                w.who(String(d.ke ?? "")),
                t.j.st[String(d.status)] ?? String(d.status ?? ""),
            ),
            oleh,
        );
    const bagian: string[] = [];
    if (typeof d.nama === "string") bagian.push(t.j.nama(d.nama));
    if (typeof d.kode === "string") bagian.push(t.j.kode(d.kode));
    if (typeof d.jabatan === "string")
        bagian.push(t.j.jabatan(d.jabatan === "anggota" ? t.anggota : namaJabatan(d.jabatan, lang)));
    if ("divisi" in d) bagian.push(t.j.divisi(d.divisi ? String(d.divisi) : t.core));
    if ((STATUS_ORANG as readonly unknown[]).includes(d.status))
        bagian.push(t.j.status(statusOrangLabel(d.status as StatusOrang, lang)));
    if ("seelabsAkun" in d) bagian.push(t.j.seelabs);
    if ("hakOverride" in d) bagian.push(t.j.hak);
    return t.j.by(bagian.join(", ") || t.j.hak, oleh);
}

export default function Jejak({ nim, c }: { nim: string; c: Ctx }) {
    const { t, lang } = c;
    const { data, errors, refresh } = usePoll(
        () =>
            getJson<{ ok: boolean; jejak: Baris[] }>(`${API}?nim=${encodeURIComponent(nim)}`).then((d) =>
                d.ok ? d.jejak : Promise.reject(new Error("jejak")),
            ),
        120_000,
        true,
        ["tim"],
        0,
        nim,
    );
    if (!data && errors)
        return (
            <p className="ed__row" role="alert">
                {t.trailFail}
                <button type="button" className="btn btn--small" onClick={refresh}>
                    {t.retry}
                </button>
            </p>
        );
    if (!data) return <div className="h-24 rounded-ctl bg-surface-1 motion-safe:animate-pulse" aria-busy="true" />;
    if (!data.length) return <p className="small">{t.noTrail}</p>;
    return (
        <Beberapa id="tim-jejak" className="org-log" lang={lang}>
            {data.map((j) => (
                <li key={j.id}>
                    <span className="small">
                        {tglWib(j.pada, lang)}, {jamMenit(j.pada, lang)}
                    </span>
                    <span>{kalimat(j, c)}</span>
                </li>
            ))}
        </Beberapa>
    );
}
