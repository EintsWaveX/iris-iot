/**
 * The 404 page. One file answers every missing path, so the language comes from the URL (/en/ is English) and
 * the way back is role-aware once /me answers.
 */
import { useEffect, useState } from "react";
import { href, useMe, dict } from "../../lib/app";
import { useTampil } from "../../lib/session/projector";
import { langOfPath, type Lang } from "../../lib/language";

const T = dict({
    id: {
        title: "Halaman Tidak Ditemukan",
        cause: "Penyebab",
        why: "Alamat ini tidak ada. Mungkin salah ketik, atau tautannya sudah lama.",
        todo: "Yang Bisa Kamu Lakukan",
        how: "Kembali ke Beranda atau pakai menu situs ini.",
        home: "Ke Beranda",
        modules: "Lihat Modul",
        dash: "Ke Dasbor",
        console: "Ke Konsol",
        rec: "Ke Rekrutmen",
    },
    en: {
        title: "Page Not Found",
        cause: "Cause",
        why: "This address doesn't exist. It may be a typo, or an old link.",
        todo: "What You Can Do",
        how: "Go back Home or use the site's menu.",
        home: "Go Home",
        modules: "Browse Modules",
        dash: "Go to Dashboard",
        console: "Go to Console",
        rec: "Back to Recruitment",
    },
});

export default function NotFound() {
    const [lang, setLang] = useState<Lang>("id");
    // A missing address under /recruitment: the way back is the recruitment page, not the practicum.
    const [oprec, setOprec] = useState(false);
    const me = useTampil(useMe());
    useEffect(() => {
        const l = langOfPath(location.pathname);
        setLang(l);
        setOprec(/^\/(?:en\/)?recruitment(?:\/|$)/.test(location.pathname));
        if (l !== "id") document.documentElement.lang = l;
    }, []);
    const t = T[lang];
    const kelanjutan: [string, string][] = oprec
        ? [
              [t.rec, "/recruitment"],
              [t.home, "/"],
          ]
        : [
              [t.home, "/"],
              ...(me?.role === "praktikan"
                  ? [[t.dash, "/dashboard"] as [string, string]]
                  : me?.role === "asisten"
                    ? [[t.console, "/session"] as [string, string]]
                    : []),
              [t.modules, "/modules"],
          ];
    return (
        <div className="v2">
            <div className="wrap nf9">
                <section className="w-full max-w-[44rem]" aria-labelledby="nf-h">
                    <p
                        className="m-0 text-[5rem]/[1] tablet:text-[8rem]/[1] font-bold text-faint tracking-[-0.04em] mono"
                        aria-hidden="true"
                    >
                        404
                    </p>
                    <h1 id="nf-h">{t.title}</h1>
                    <dl className="nf9__dl">
                        <div>
                            <dt>{t.cause}</dt>
                            <dd>{t.why}</dd>
                        </div>
                        <div>
                            <dt>{t.todo}</dt>
                            <dd>{t.how}</dd>
                        </div>
                    </dl>
                    <div className="acts flex-wrap">
                        {kelanjutan.map(([label, path], i) => (
                            <a key={path} className={i ? "btn" : "btn btn--primary"} href={href(lang, path)}>
                                {label}
                            </a>
                        ))}
                    </div>
                </section>
            </div>
        </div>
    );
}
