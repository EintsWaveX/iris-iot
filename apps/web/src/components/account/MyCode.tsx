/** My assistant code: while it can be changed I ask for others here, and read what was decided. Nothing when there is nothing to say. */
import { useEffect, useState } from "react";
import { meChanged } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { useMyCode } from "../../lib/recruitment/admission/client";
import { isFail, recPost } from "../../lib/recruitment/client";
import { saat } from "../recruitment/waktu";
import CodeChoices, { CodeWishesDialog } from "../team/CodeChoices";
import { A } from "./akunStrings";

export default function MyCode({ lang, kode }: { lang: Lang; kode?: string | null }) {
    const t = A[lang].code;
    const { data, refresh } = useMyCode();
    const [busy, setBusy] = useState(false);
    const [writing, setWriting] = useState(false);
    // Somebody just gave me another one: the page's own copy of who I am is older.
    useEffect(() => {
        if (data && data.kode !== kode) meChanged();
    }, [data, kode]);
    if (!data) return null;
    const { window: w, request: r } = data;
    const open = w.state === "open";
    if (!open && !r && w.state !== "soon") return null;
    const waiting = r?.status === "waiting";
    const time = (iso: string) => `${saat(iso, lang)} WIB`;

    /** true when it was saved, else why not. */
    async function ask(wanted: string[]): Promise<true | string> {
        setBusy(true);
        const x = await recPost<{ ok: true }>("code-ask", { wanted });
        setBusy(false);
        refresh();
        if (!isFail(x)) return (window.Toast?.show(wanted.length ? t.sent : t.withdrawn, "ok"), true);
        if (x.kode === "kode_bermasalah") return t.taken(String(x.code ?? ""));
        return x.kode === "usul_ditutup" ? t.closed : t.fail;
    }
    const press = async (wanted: string[]) => {
        const said = await ask(wanted);
        if (said !== true) window.Toast?.show(said, "danger");
    };
    return (
        <section className="card" aria-labelledby="akun-kode" data-kode={data.kode}>
            <div className="card__head">
                <div>
                    <h2 id="akun-kode">{t.title(data.kode)}</h2>
                    <p className="small">
                        {open
                            ? w.closes
                                ? t.until(time(w.closes))
                                : t.open
                            : w.state === "soon"
                              ? t.opens(time(w.opens!))
                              : t.closed}
                    </p>
                </div>
                <div className="acts">
                    {waiting && (
                        <button type="button" className="btn btn--small" disabled={busy} onClick={() => void press([])}>
                            {t.withdraw}
                        </button>
                    )}
                    {open && (
                        <button type="button" className="btn btn--small" onClick={() => setWriting(true)}>
                            {waiting ? t.edit : t.ask}
                        </button>
                    )}
                </div>
            </div>
            {r && !waiting && (
                <p role="status">{r.status === "given" ? t.given(data.kode) : t.refused(r.reason ?? "")}</p>
            )}
            {r && waiting && (
                <>
                    <p className="small">{r.wanted.every((x) => x.state === "taken") ? t.allTaken : t.waiting}</p>
                    <CodeChoices
                        lang={lang}
                        wishes={r.wanted}
                        disabled={busy || !open}
                        label={t.first}
                        onPick={(x) => void press([x, ...r.wanted.map((y) => y.kode).filter((y) => y !== x)])}
                    />
                </>
            )}
            {writing && (
                <CodeWishesDialog
                    lang={lang}
                    title={t.ask}
                    sub={t.rules}
                    save={t.send}
                    wanted={waiting ? r.wanted.map((x) => x.kode) : []}
                    busy={busy}
                    onSave={ask}
                    onClose={() => setWriting(false)}
                />
            )}
        </section>
    );
}
