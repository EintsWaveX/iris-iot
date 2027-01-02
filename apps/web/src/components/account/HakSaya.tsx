/** Akun, Hak Saya: every right in plain words, where it comes from (Inti, division, DEV, Kepala, or the Admin who gave it), and each change an Admin made. */
import { getJson, jamMenit, type Me } from "../../lib/app";
import { HAK, asalHak, perubahanHak, type HakKey, type HakNilai } from "../../lib/rights";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/language";
import { hakLabel } from "../../lib/labels";
import { useDirektori } from "../../lib/team/people";
import { tglWib } from "../team/data";
import Badge from "../ui/Badge";
import Beberapa from "../ui/Beberapa";
import { A } from "./akunStrings";

type Jejak = Parameters<typeof perubahanHak>[0][number];

export default function HakSaya({ lang, me }: { lang: Lang; me: Me }) {
    const t = A[lang];
    const dir = useDirektori();
    const jejak = usePoll(
        () =>
            getJson<{ ok: boolean; jejak: Jejak[] }>(`/api/session/tim?nim=${encodeURIComponent(me.nim)}`).then((d) =>
                d.ok ? perubahanHak(d.jejak) : Promise.reject(new Error("jejak")),
            ),
        300_000,
        true,
        ["tim"],
    );
    const ubah = jejak.data;

    const orang = { tier: me.tier ?? "asisten", badges: me.badges ?? [], divisi: me.kodeDivisi };
    const asal = (k: HakKey, v: HakNilai) => {
        const a = asalHak(orang, k, v);
        if (a === null) return "";
        if (a === "divisi") return t.asal.divisi(me.kodeDivisi ?? "");
        if (a !== "admin") return t.asal[a];
        const oleh = ubah?.find((u) => u.key === k)?.oleh;
        return t.asal.admin(oleh ? dir.nama(oleh) : "");
    };

    return (
        <div className="akun-dua desktop:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)]">
            <section className="card" aria-labelledby="akun-hak">
                <div className="card__head">
                    <div>
                        <h2 id="akun-hak">{t.tab.hak}</h2>
                        <p className="small">{t.hakSub}</p>
                    </div>
                </div>
                <ul className="akun-hak">
                    {HAK.map((k) => {
                        const v = me.hak?.[k] ?? false;
                        const dari = asal(k, v);
                        return (
                            <li key={k} data-on={v !== false || undefined}>
                                <span>
                                    <b>{hakLabel(k, lang)}</b>
                                    <span className="small">{t.isi[k]}</span>
                                </span>
                                <span>
                                    <Badge tone={v ? "ok" : "muted"}>
                                        {v === "own" ? t.slotmu : v ? t.ya : t.tidak}
                                    </Badge>
                                    {dari && <span className="small">{dari}</span>}
                                </span>
                            </li>
                        );
                    })}
                </ul>
                <p className="small">{t.minta}</p>
            </section>
            <section className="card" aria-labelledby="akun-riwayat">
                <h2 id="akun-riwayat" className="h3">
                    {t.riwayat}
                </h2>
                {!ubah ? (
                    jejak.errors > 0 ? (
                        <p className="ed__row" role="alert">
                            {t.riwayatGagal}
                            <button type="button" className="btn btn--small" onClick={jejak.refresh}>
                                {t.coba}
                            </button>
                        </p>
                    ) : (
                        <div className="h-24 rounded-ctl bg-surface-1 motion-safe:animate-pulse" aria-busy="true" />
                    )
                ) : ubah.length === 0 ? (
                    <p className="small">{t.kosong}</p>
                ) : (
                    <Beberapa id="hak-ubah" className="org-log" lang={lang}>
                        {ubah.map((u) => (
                            <li key={`${u.pada}${u.key}`}>
                                <span className="small">
                                    {tglWib(u.pada, lang)}, {jamMenit(u.pada, lang)}
                                </span>
                                <span>{t.ubah(hakLabel(u.key, lang), u.jadi, dir.nama(u.oleh))}</span>
                            </li>
                        ))}
                    </Beberapa>
                )}
            </section>
        </div>
    );
}
