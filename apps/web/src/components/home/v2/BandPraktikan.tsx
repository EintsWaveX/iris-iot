/** A praktikan's band under the hero: their running session and the way into it, or their four modules while none runs. */
import { getJson, href, KELOMPOK_NAMA, MODUL_NAMA, useSessionNow, type Me } from "../../../lib/app";
import { useAliranAtauTopik } from "../../../lib/aliran-ruang";
import { usePoll } from "../../../lib/hooks";
import type { Lang } from "../../../lib/kelas";
import { kelompokLabel, modulLabel } from "../../../lib/labels";
import { tampil } from "../../../lib/nomor-tampil";
import { openSignIn } from "../../../lib/signin";
import { panggilan } from "../../../lib/tot";
import { DS } from "../../dashboard/dashStrings";
import type { Hasil, Praktikum } from "../../dashboard/v2/jenis";
import Jejak from "../../dashboard/v2/Jejak";
import { warna } from "../../schedule/v2/Kode";
import { journeyFrom } from "../../shared/Instruments";
import Badge from "../../v2/Badge";
import { H } from "../homeStrings";
import { BR } from "./berandaStrings";

/** `pro`: the group on the projector; the band then greets the group and says nothing personal. */
export default function BandPraktikan({ lang, me, pro }: { lang: Lang; me: Me; pro: number | null }) {
    const h = H[lang];
    const v = BR[lang];
    const now = useSessionNow();
    const s = now.data && now.data.milikSaya !== false ? now.data : null;
    const hasil = usePoll(
        () => getJson<Hasil>(`/api/session/results${pro ? `?kelompok=${pro}` : ""}`),
        60_000,
        !!s,
        ["sesi"],
        0,
        pro,
    );
    useAliranAtauTopik(
        { ruang: "sesi", sesiId: s?.id ?? null },
        ["jawaban"],
        ["jawaban"],
        hasil.refresh,
        !!s,
        pro ?? me.kelompok ?? null,
    );
    const riwayat = usePoll(
        () => getJson<{ ok: boolean; praktikum: Praktikum[] }>("/api/session/mine"),
        120_000,
        !pro && !s && (now.updatedAt !== null || now.errors > 0),
        ["sesi"],
    );
    if (now.updatedAt === null && !now.errors) return <div className="card band9 band9--tunggu" aria-busy="true" />;

    const d = s && hasil.data?.ok ? hasil.data : null;
    const k = pro ?? d?.kelompok?.nomor ?? me.kelompok ?? null;
    const nama = k ? KELOMPOK_NAMA[tampil(k)] : undefined;
    const kelompok = k ? [kelompokLabel(k, lang), nama].filter(Boolean).join(" · ") : null;
    const sapa = h.hello(pro ? nama || kelompokLabel(pro, lang) : panggilan(me));
    if (s)
        return (
            <section className="card band9" aria-labelledby="ber-aku" style={k ? warna(tampil(k)) : undefined}>
                <div>
                    <Badge tone="ok">{h.inPracticum}</Badge>
                    <h2 id="ber-aku">{sapa}</h2>
                    <p>
                        {v.jalan(`${modulLabel(s.modul, lang)} · ${MODUL_NAMA[s.modul]}`, kelompok)}{" "}
                        {!pro && d?.asisten && v.asisten(d.asisten.nama, d.asisten.kode)}
                    </p>
                    {d?.blank && <p className="small">{v.blank(d.blank.benar, d.blank.total)}</p>}
                </div>
                <div className="acts">
                    <a className="btn btn--primary" href={href(lang, `/modules/${s.modul}`)}>
                        {v.praktikum}
                    </a>
                    <a className="btn" href={href(lang, "/dashboard")}>
                        {v.dasbor}
                    </a>
                </div>
            </section>
        );
    // Their session runs, but they signed in without joining it.
    if (!pro && now.data?.milikSaya === false && now.data.bisaIkut === true)
        return (
            <section className="card band9" aria-labelledby="ber-aku">
                <div>
                    <h2 id="ber-aku">{DS[lang].ikutH}</h2>
                    <p>{DS[lang].ikutP}</p>
                </div>
                <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => openSignIn(undefined, { ikut: true })}
                >
                    {DS[lang].ikutBtn}
                </button>
            </section>
        );
    return (
        <section className="card band9" aria-labelledby="ber-aku">
            <div>
                <h2 id="ber-aku">{sapa}</h2>
                {now.updatedAt !== null && <p>{h.noSessionP}</p>}
                {kelompok && <p className="small">{kelompok}</p>}
            </div>
            {riwayat.data?.ok && (
                <Jejak
                    lang={lang}
                    stops={journeyFrom(riwayat.data.praktikum, null)}
                    onPick={(x) => location.assign(href(lang, `/modules/${x.m}`))}
                />
            )}
        </section>
    );
}
