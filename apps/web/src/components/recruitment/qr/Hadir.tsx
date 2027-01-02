/**
 * /recruitment/hadir, where a phone lands after scanning the wall: it sends the token in
 * the address, or the code typed from the screen, and says what the server answered. The token stays in the address
 * until an answer came, so a lost connection or a sign-in in between does not lose the scan. A token lives about
 * twenty seconds: after a slow sign-in the answer is "berganti", and the code on the screen is typed instead.
 */
import { useEffect, useRef, useState } from "react";
import { CheckCircleIcon, WarningIcon } from "@phosphor-icons/react";
import { href } from "../../../lib/app";
import { jamServer } from "../../../lib/clock";
import type { Lang } from "../../../lib/language";
import { bukaAkun, isFail, recPost, useRecAkun } from "../../../lib/recruitment/client";
import { tanggalWib } from "../../../lib/recruitment/gates";
import type { AttendResponse } from "../../../lib/recruitment/types";
import Field from "../../ui/Field";
import LoadView from "../../ui/LoadView";
import { CAAS } from "../caas/caasStrings";
import { judulAcara } from "../judul";
import { S2 } from "../s2Strings";
import { kapanAcara, tgl } from "../waktu";

type Hasil = { v: keyof (typeof S2)["id"]["qr"]["scan"]; sub: string };
const ambilToken = () => new URLSearchParams(location.search).get("t");

export default function Hadir({ lang }: { lang: Lang }) {
    const t = S2[lang].qr;
    const c = CAAS[lang];
    // The scan counts for the CaAs's own account, never for a practicum sign-in.
    const akun = useRecAkun();
    const [putus, setPutus] = useState(false);
    const masuk = !!akun.data?.account && !putus;
    const [hasil, setHasil] = useState<Hasil | null>(null);
    const [kode, setKode] = useState("");
    const [kurang, setKurang] = useState(false);
    const [busy, setBusy] = useState(false);
    const input = useRef<HTMLInputElement>(null);

    async function kirim(body: { token: string } | { code: string }) {
        // A code typed by hand takes the place of the scan, also for Coba Lagi.
        if ("code" in body) history.replaceState(history.state, "", location.pathname);
        setBusy(true);
        const r = await recPost<AttendResponse>("attend", body);
        setBusy(false);
        if (isFail(r) && r.status === 401) return setPutus(true);
        if (isFail(r) && (r.kode === "offline" || r.status >= 500))
            return setHasil({ v: "gagal", sub: t.scanSub.gagal });
        if ("token" in body) history.replaceState(history.state, "", location.pathname);
        if (!isFail(r)) {
            const acara = judulAcara(r.event, lang);
            return setHasil(
                r.sudah
                    ? { v: "sudah", sub: t.scanSub.sudah(acara) }
                    : {
                          v: "hadir",
                          sub: t.scanSub.hadir(
                              acara,
                              `${kapanAcara(r.event, lang)} · ${tanggalWib(new Date(jamServer())).jam} WIB`,
                          ),
                      },
            );
        }
        const w = typeof r.mine === "string" ? tanggalWib(new Date(r.mine)) : null;
        const peta: Record<string, Hasil> = {
            qr_berganti: { v: "berganti", sub: t.scanSub.berganti },
            bukan_tahapmu: { v: "tahap", sub: t.scanSub.tahap },
            jendela_tutup: { v: "tutup", sub: t.scanSub.tutup },
            absensi_belum: {
                v: "akhir",
                sub: t.scanSub.akhir(typeof r.opensAt === "string" ? r.opensAt : null),
            },
            tidak_ditemukan: { v: "belum", sub: t.scanSub.belum },
            bukan_jadwalmu: {
                v: "bukan",
                sub: t.scanSub.bukan(w && `${tgl(w.tanggal, lang)}, ${w.jam}`),
            },
        };
        setHasil(peta[r.kode] ?? { v: "gagal", sub: t.scanSub.gagal });
    }
    // A scan sends itself, once.
    useEffect(() => {
        const token = ambilToken();
        if (masuk && token) void kirim({ token });
    }, [masuk]);

    if (akun.updatedAt === null)
        return (
            <div className="v2">
                <div className="wrap rk">
                    <LoadView lang={lang} poll={akun} loading={c.memuat} failed={c.gagal} body={c.gagalIsi} />
                </div>
            </div>
        );
    const beres = hasil?.v === "hadir" || hasil?.v === "sudah";
    const token = hasil?.v === "gagal" ? ambilToken() : null;
    return (
        <div className="v2">
            <div className="wrap rk">
                <section className="card rk-hadir" aria-labelledby="hd-h">
                    <h1 id="hd-h">{t.title}</h1>
                    <div role="status">
                        {hasil && masuk && (
                            <div className="rk-amplop">
                                <span className="rk-amplop__ik" data-nada={beres ? "ok" : "warn"} aria-hidden="true">
                                    {beres ? <CheckCircleIcon /> : <WarningIcon />}
                                </span>
                                <h2>{t.scan[hasil.v]}</h2>
                                <p>{hasil.sub}</p>
                            </div>
                        )}
                    </div>
                    {!masuk ? (
                        <>
                            <p>{c.hadir.masuk}</p>
                            <button
                                type="button"
                                className="btn btn--primary btn--lg h-auto min-h-12 whitespace-normal"
                                onClick={() => bukaAkun()}
                            >
                                {t.signIn2}
                            </button>
                        </>
                    ) : beres ? (
                        <a className="btn btn--lg" href={href(lang, "/recruitment")}>
                            {t.myJourney}
                        </a>
                    ) : (
                        <>
                            {token && (
                                <button
                                    type="button"
                                    className="btn btn--primary btn--lg"
                                    disabled={busy}
                                    onClick={() => void kirim({ token })}
                                >
                                    {c.coba}
                                </button>
                            )}
                            {!hasil && <p>{c.hadir.isi}</p>}
                            <form
                                noValidate
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    const pendek = kode.replace(/\s/g, "").length < 6;
                                    setKurang(pendek);
                                    if (pendek) input.current?.focus();
                                    else if (!busy) void kirim({ code: kode });
                                }}
                            >
                                <Field label={t.code} error={kurang ? c.hadir.kurang : undefined}>
                                    <input
                                        ref={input}
                                        className="rk-hadir__in"
                                        maxLength={7}
                                        value={kode}
                                        autoCapitalize="characters"
                                        autoComplete="off"
                                        autoCorrect="off"
                                        spellCheck={false}
                                        enterKeyHint="send"
                                        placeholder={t.codePh}
                                        onChange={(e) => setKode(e.target.value.toUpperCase())}
                                    />
                                </Field>
                                <button
                                    type="submit"
                                    className={`btn btn--lg${token ? "" : " btn--primary"}`}
                                    disabled={busy}
                                >
                                    {t.title}
                                </button>
                            </form>
                        </>
                    )}
                </section>
            </div>
        </div>
    );
}
