/** A group's blanks, file by file (mockup 04): the line with the group's answer, its tries, who and when, the key when asked for,
 *  and the way to that blank on the group's Code page. */
import { useEffect, useRef, useState } from "react";
import { ArrowSquareOutIcon, WarningIcon } from "@phosphor-icons/react";
import { getJson, href, jamMenit } from "../../../lib/app";
import { useAliranAtauTopik } from "../../../lib/aliran-ruang";
import type { Say } from "../../../lib/konsol-room";
import { dengar } from "../../../lib/siaran";
import Badge from "../../v2/Badge";
import { ROOM } from "../roomStrings";
import { SIDE } from "../sideStrings";
import { Lead, type GroupPageProps } from "./GroupPage";
import Switch from "../../v2/Switch";

interface Blank {
    nomor: number;
    baris: number;
    kode: string;
    kunci: string;
    isi: string;
    benar: boolean;
    percobaan: number;
    salah: number;
    oleh: string | null;
    pada: string | null;
}
interface Data {
    ok: boolean;
    kode?: string;
    modul: number;
    berkas: { slug: string; path: string; blank: Blank[] }[];
}

const SARING = {
    semua: () => true,
    belum: (b: Blank) => !b.benar,
    macet: (b: Blank) => !b.benar && b.salah >= 2,
};
type Saring = keyof typeof SARING;

export default function BlankPart({
    lang,
    g,
    sesi,
    kolom,
    soal,
    kunci,
    onKunci,
    ended,
    say,
}: GroupPageProps & { say: Say }) {
    const t = SIDE[lang];
    const r = ROOM[lang];
    const [data, setData] = useState<Data | null>(null);
    const [gagal, setGagal] = useState(false);
    const [saring, setSaring] = useState<Saring>("belum");
    const list = useRef<HTMLUListElement>(null);
    const muat = useRef<() => void>(() => {});

    useEffect(() => {
        let hidup = true;
        let ulang: ReturnType<typeof setTimeout>;
        muat.current = () => {
            clearTimeout(ulang);
            getJson<Data>(`/api/modul/blank?kelompok=${g.id}&lang=${lang}${ended ? `&sesiId=${sesi.id}` : ""}`)
                .then((d) => hidup && (setData(d), setGagal(!d.ok && d.kode !== "tidak_ada_sesi")))
                .catch(() => {
                    if (!hidup) return;
                    setGagal(true);
                    ulang = setTimeout(() => muat.current(), 5000);
                });
        };
        muat.current();
        const lepas = dengar(["kode"], () => muat.current()); // a new code version from Kode Jurnal
        return () => {
            hidup = false;
            clearTimeout(ulang);
            lepas();
        };
    }, [g.id, lang, ended, sesi.id]);
    useAliranAtauTopik({ ruang: "sesi", sesiId: sesi.id }, ["jawaban"], ["jawaban"], () => muat.current(), true, g.id);

    // A blank picked elsewhere: every blank shows, then it comes into view.
    useEffect(() => {
        if (!soal || !data?.ok) return;
        setSaring("semua");
        requestAnimationFrame(() =>
            list.current
                ?.querySelector(`[data-soal="${soal}"]`)
                ?.scrollIntoView({ behavior: "smooth", block: "center" }),
        );
    }, [soal, !!data?.ok]);

    const semua = data?.ok ? data.berkas.flatMap((f) => f.blank) : [];
    return (
        <>
            <Lead tone={say.tone}>{say.text}</Lead>
            <div className="gp__bar">
                <div className="seg" role="group" aria-label={r.lens.blank}>
                    {(["semua", "belum", "macet"] as const).map((k) => (
                        <button key={k} type="button" aria-pressed={saring === k} onClick={() => setSaring(k)}>
                            {{ semua: t.all, belum: t.notRight, macet: t.stuck }[k]}
                            <span className="n">{semua.filter(SARING[k]).length}</span>
                        </button>
                    ))}
                </div>
                <Switch checked={kunci} onChange={onKunci}>
                    {r.keys}
                </Switch>
            </div>
            {kunci && (
                <p className="kwarn">
                    <WarningIcon aria-hidden="true" />
                    {r.keysWarn}
                </p>
            )}
            {!data?.ok ? (
                gagal || data ? (
                    <p className="small">{gagal ? t.fail : t.noSession}</p>
                ) : (
                    <span className="skeleton" style={{ height: 240 }} aria-busy="true" />
                )
            ) : (
                <ul className="blk" ref={list}>
                    {semua.filter(SARING[saring]).length === 0 && <li className="small">{t.noneIn}</li>}
                    {data.berkas.map((f) => {
                        const rows = f.blank.filter(SARING[saring]);
                        return (
                            rows.length > 0 && [
                                <li key={f.slug} className="blk__file">
                                    {f.path.split("/").pop()}
                                </li>,
                                ...rows.map((b) => {
                                    const kode = `m${data.modul}.${f.slug}.${b.nomor}`;
                                    const label = kolom.find((k) => k.soal === kode)?.label ?? String(b.nomor);
                                    const [pre, post = ""] = b.kode.trim().split(/_{4,}/);
                                    const n = b.salah || b.percobaan;
                                    const salah = !b.benar && (n > 0 || !!b.isi.trim());
                                    return (
                                        <li key={kode} data-soal={kode} data-focus={soal === kode || undefined}>
                                            <div className="blk__top">
                                                <span className="t-code">{label}</span>
                                                <Badge tone={b.benar ? "ok" : salah ? "warn" : "muted"}>
                                                    {b.benar ? r.stRight : salah ? r.stWrong(n) : r.stEmpty}
                                                </Badge>
                                                <span className="blk__who">
                                                    {b.oleh && b.pada && (
                                                        <>
                                                            {b.oleh} · <span className="mono">{jamMenit(b.pada)}</span>{" "}
                                                            ·{" "}
                                                        </>
                                                    )}
                                                    {t.line} <span className="mono">{b.baris}</span>
                                                </span>
                                                {!ended && (
                                                    <a
                                                        className="icon-btn icon-btn--sm"
                                                        href={href(
                                                            lang,
                                                            `/modules/${data.modul}?lihat=${g.nomor}&step=code&blank=${f.slug}.${b.nomor}`,
                                                        )}
                                                        aria-label={t.code(label)}
                                                        title={t.code(label)}
                                                    >
                                                        <ArrowSquareOutIcon aria-hidden="true" />
                                                    </a>
                                                )}
                                            </div>
                                            <code>
                                                {pre}
                                                <mark className={salah ? "no" : undefined}>
                                                    {b.isi.trim() ? b.isi : "________"}
                                                </mark>
                                                {post}
                                            </code>
                                            {kunci && (
                                                <p className="key">
                                                    {r.key} <span className="mono">{b.kunci}</span>
                                                </p>
                                            )}
                                        </li>
                                    );
                                }),
                            ]
                        );
                    })}
                </ul>
            )}
        </>
    );
}
