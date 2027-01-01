/** My SeeLabs account name, saved through Tim (anyone may set their own). Never a password: the robot card beside it seals that. */
import { useState } from "react";
import { getJson, href, postJson } from "../../lib/app";
import { useTahanPergi } from "../../lib/belum-simpan";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";
import { SL } from "../console/seelabs/strings";
import { useJaga, type Jaga } from "../schedule/v2/fokus";
import Field from "../v2/Field";
import { A } from "./akunStrings";

export default function AkunSeelabs({
    lang,
    nim,
    jaga,
}: {
    lang: Lang;
    nim: string;
    jaga: React.RefObject<Jaga | null>;
}) {
    const t = A[lang];
    const s = SL[lang];
    const akun = usePoll(
        () =>
            getJson<{ ok: boolean; orang: { nim: string; seelabsAkun: string | null }[] }>("/api/session/tim").then(
                (d) =>
                    d.ok
                        ? { nama: d.orang.find((o) => o.nim === nim)?.seelabsAkun ?? "" }
                        : Promise.reject(new Error("tim")),
            ),
        300_000,
        true,
        ["tim"],
    );
    /** What I typed; null follows what is saved, also from another device. */
    const [ketik, setKetik] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const tersimpan = akun.data?.nama;
    const kotor = ketik !== null && ketik.trim() !== tersimpan;

    async function simpan(): Promise<boolean> {
        const nama = (ketik ?? "").trim();
        setBusy(true);
        const r = await postJson<{ ok: boolean }>("/api/session/tim", {
            aksi: "ubah",
            nim,
            seelabs: nama,
        }).catch(() => ({ ok: false }));
        setBusy(false);
        window.Toast?.show(r.ok ? s.acctSaved : s.codeFallback, r.ok ? "ok" : "danger");
        if (!r.ok) return false;
        akun.ubah(() => ({ nama }));
        setKetik((x) => (x?.trim() === nama ? null : x));
        return true;
    }
    useTahanPergi(kotor);
    useJaga(jaga, kotor ? { body: t.slTanya, simpan } : null);

    return (
        <section className="card" aria-labelledby="akun-sl">
            <div className="card__head">
                <h2 id="akun-sl">{t.slH}</h2>
                <a className="btn btn--small" href={href(lang, "/session#seelabs")}>
                    {s.howTo}
                </a>
            </div>
            {tersimpan === undefined ? (
                akun.errors > 0 ? (
                    <p className="ed__row" role="alert">
                        {t.slGagal}
                        <button type="button" className="btn btn--small" onClick={akun.refresh}>
                            {t.coba}
                        </button>
                    </p>
                ) : (
                    <div className="h-24 rounded-ctl bg-surface-1 motion-safe:animate-pulse" aria-busy="true" />
                )
            ) : (
                <form
                    className="akun-nama"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (kotor && !busy) void simpan();
                    }}
                >
                    <Field label={s.acctName} hint={s.acctNever}>
                        <input
                            className="mono"
                            value={ketik ?? tersimpan}
                            placeholder={s.acctNamePh}
                            maxLength={80}
                            autoComplete="off"
                            spellCheck={false}
                            onChange={(e) => setKetik(e.target.value)}
                        />
                    </Field>
                    <button
                        type="submit"
                        className="btn btn--primary"
                        disabled={!kotor || busy}
                        aria-busy={busy || undefined}
                    >
                        {s.save}
                    </button>
                </form>
            )}
        </section>
    );
}
