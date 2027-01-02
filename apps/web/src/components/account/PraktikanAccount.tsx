/**
 * The Praktikan's account: name, NIM and group, then a card per module of the semester with when they did it, whether the score was sent, their
 * feedback and the way to its summary. No password: a Praktikan signs in with the NIM only.
 */
import { GaugeIcon, SignOutIcon } from "@phosphor-icons/react";
import type { CSSProperties } from "react";
import { useAliranAtauTopik } from "../../lib/live/session-room";
import {
    getJson,
    href,
    KELOMPOK_NAMA,
    MODUL_NAMA,
    meChanged,
    postJson,
    tanggalPanjang,
    useSessionNow,
    type Me,
} from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/language";
import { kelompokLabel, modulLabel, slotLabel } from "../../lib/labels";
import { tampil } from "../../lib/session/group-number";
import { kartuModul, umpanDi } from "../../lib/session/practicum-history";
import type { Praktikum } from "../dashboard/jenis";
import Badge from "../ui/Badge";
import PageHeader from "../ui/PageHeader";
import LoadView from "../ui/LoadView";
import { A } from "./akunStrings";
import TombolTampilan from "./TombolTampilan";

function Kartu({ modul, p, umpan, lang }: { modul: number; p: Praktikum | null; umpan: boolean; lang: Lang }) {
    const t = A[lang];
    const nama = MODUL_NAMA[modul];
    const dasbor = href(lang, "/dashboard");
    const ke = p ? `${dasbor}?view=summary&session=${p.sesiId}` : nama && href(lang, `/modules/${modul}`);
    const selesai = p?.status === "selesai";
    // A module past the handbook's four has no page yet: its number is its name.
    const judul = nama ?? modulLabel(modul, lang);
    return (
        <li>
            <article
                className="card mcard akun-mod"
                data-ikut={p ? "" : undefined}
                style={{ "--m": `var(--mod-${modul})` } as CSSProperties}
            >
                <div className="flex items-center justify-between gap-2 min-h-7">
                    <p className="eyebrow">{modulLabel(modul, lang)}</p>
                    <Badge tone={selesai ? "ok" : p ? "accent" : "muted"}>
                        {selesai ? t.selesai : p ? t.berjalan : t.belumIkut}
                    </Badge>
                </div>
                <h3>{ke ? <a href={ke}>{judul}</a> : judul}</h3>
                {p ? (
                    <p className="small">
                        {[tanggalPanjang(p.tanggal, lang), p.slot && slotLabel(p.slot)].filter(Boolean).join(" · ")}
                    </p>
                ) : (
                    nama && <p className="small">{t.belumIkutSub}</p>
                )}
                {p && (
                    <div className="mcard__f">
                        {p.terkirim && p.rataRata !== null ? (
                            <span className="akun-rata">
                                <span className="small">{t.rata}</span> <b className="mono">{p.rataRata}</b>
                            </span>
                        ) : (
                            <span className="small">{t.nilaiTunggu}</span>
                        )}
                        {umpan ? (
                            <a
                                className="btn btn--small btn--primary"
                                href={`${dasbor}?view=feedback&session=${p.sesiId}`}
                            >
                                {t.fbAsk}
                            </a>
                        ) : (
                            selesai && p.sudahUmpanBalik && <span className="small">{t.fbSudah}</span>
                        )}
                    </div>
                )}
            </article>
        </li>
    );
}

export default function PraktikanAccount({ lang, me }: { lang: Lang; me: Me }) {
    const t = A[lang];
    const mine = usePoll(
        () =>
            getJson<{ ok: boolean; jumlahModul: number; praktikum: Praktikum[] }>("/api/session/mine").then((d) =>
                d.ok ? d : Promise.reject(new Error("mine")),
            ),
        120_000,
        true,
        ["sesi", "nilai", "jurnal", "tangkapan"],
    );
    const kini = useSessionNow();
    useAliranAtauTopik({ ruang: "sesi", sesiId: kini.data?.id ?? null }, ["jawaban"], ["jawaban"], mine.refresh);
    const umpan = umpanDi((mine.data?.praktikum ?? []).filter((p) => p.status !== "batal"));
    const k = me.kelompok ?? 0;
    const vela = k ? KELOMPOK_NAMA[tampil(k)] : undefined;

    async function keluar() {
        try {
            await postJson("/api/auth/logout");
        } finally {
            meChanged();
            location.assign(href(lang, "/"));
        }
    }

    return (
        <div className="v2">
            <div className="wrap prk">
                <PageHeader
                    title={me.nama}
                    context={[`NIM ${me.nim}`, k > 0 && kelompokLabel(k, lang), vela].filter(Boolean).join(" · ")}
                    action={
                        <div className="acts">
                            <a className="btn" href={href(lang, "/dashboard")}>
                                <GaugeIcon aria-hidden="true" />
                                {t.dasbor}
                            </a>
                            <TombolTampilan lang={lang} />
                            <button type="button" className="btn" title={t.keluarSub} onClick={() => void keluar()}>
                                <SignOutIcon aria-hidden="true" />
                                {t.keluar}
                            </button>
                        </div>
                    }
                />
                <div className="mods-h">
                    <h2>{t.prak}</h2>
                    <p>{t.prakSub}</p>
                </div>
                {mine.data ? (
                    <ul className="mgrid">
                        {kartuModul(mine.data.praktikum, mine.data.jumlahModul).map(({ modul, sesi }) => (
                            <Kartu
                                key={modul}
                                modul={modul}
                                p={sesi}
                                umpan={sesi !== null && sesi.sesiId === umpan}
                                lang={lang}
                            />
                        ))}
                    </ul>
                ) : (
                    <LoadView
                        lang={lang}
                        poll={mine}
                        loading={
                            <div
                                className="h-96 rounded-card bg-surface-1 motion-safe:animate-pulse"
                                aria-busy="true"
                            />
                        }
                        failed={t.prakGagal}
                    />
                )}
            </div>
        </div>
    );
}
