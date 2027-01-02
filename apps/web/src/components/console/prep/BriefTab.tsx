/** Ringkasan Modul: the lab's own summary and steps per module and language, over the module's text. What is typed stays while another module or language is looked at. */
import { useState } from "react";
import { getJson, MODUL_NAMA, postJson, type Me } from "../../../lib/app";
import { useTahanPergi } from "../../../lib/unsaved";
import { usePoll } from "../../../lib/hooks";
import { jamServer } from "../../../lib/clock";
import type { Lang } from "../../../lib/language";
import { modulLabel } from "../../../lib/labels";
import { useDirektori } from "../../../lib/team/people";
import { modulDariUrl } from "../../grading/halaman";
import Field from "../../ui/Field";
import LoadView from "../../ui/LoadView";
import { kapan } from "./kapan";
import { TS } from "./tabStrings";
import { useBolehJadwal } from "./TanpaHak";
import id1 from "../../../content/modules/id/1.json";
import id2 from "../../../content/modules/id/2.json";
import id3 from "../../../content/modules/id/3.json";
import id4 from "../../../content/modules/id/4.json";
import en1 from "../../../content/modules/en/1.json";
import en2 from "../../../content/modules/en/2.json";
import en3 from "../../../content/modules/en/3.json";
import en4 from "../../../content/modules/en/4.json";

/** The modules' own summaries, per language: what shows until the lab writes its own (modul_brief). */
const BAWAAN: Record<"id" | "en", Record<number, { ringkasan: string[] }>> = {
    id: { 1: id1, 2: id2, 3: id3, 4: id4 },
    en: { 1: en1, 2: en2, 3: en3, 4: en4 },
};

interface Row {
    modul: number;
    bahasa: string;
    isi: { ringkasan: string; langkah: string[] };
    diubahOleh: string;
    diubahPada: string;
}
interface Teks {
    umum: string;
    langkah: string;
}
const baris = (s: string) =>
    s
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean);

export default function BriefTab({ lang, me }: { lang: Lang; me: Me }) {
    const t = TS[lang];
    const boleh = useBolehJadwal();
    const dir = useDirektori();
    // Uncached (segar): the edge copy would show the text from before a save.
    const brief = usePoll(
        () =>
            getJson<{ ok: boolean; brief: Row[] }>("/api/session/brief?segar=1").then((d) =>
                d.ok ? d.brief : Promise.reject(new Error("brief")),
            ),
        120_000,
        true,
        ["brief"],
    );
    const [m, setM] = useState(() => modulDariUrl() ?? 1);
    const [lg, setLg] = useState<Lang>(lang);
    /** What is typed and not saved, by module and language, with the save it started from. */
    const [tulis, setTulis] = useState<Record<string, Teks & { dari: string | null }>>({});
    const [sibuk, setSibuk] = useState(false);
    const belum = Object.keys(tulis);
    useTahanPergi(belum.length > 0);

    if (!brief.data)
        return (
            <LoadView
                lang={lang}
                poll={brief}
                loading={<div className="h-96 rounded-card bg-surface-1 motion-safe:animate-pulse" aria-busy="true" />}
                failed={t.failTitle}
            />
        );

    const kunci = `${m}-${lg}`;
    const row = brief.data.find((r) => r.modul === m && r.bahasa === lg);
    const bawaan = BAWAAN[lg][m]!.ringkasan;
    const asli: Teks = row
        ? { umum: row.isi.ringkasan, langkah: row.isi.langkah.join("\n") }
        : { umum: bawaan.join("\n\n"), langkah: "" };
    const isi = tulis[kunci] ?? asli;
    const lepas = () => setTulis(({ [kunci]: _, ...sisa }) => sisa);
    const ubah = (x: Partial<Teks>) => {
        const baru = { ...isi, ...x };
        if (baru.umum === asli.umum && baru.langkah === asli.langkah) lepas();
        else
            setTulis((s) => ({
                ...s,
                [kunci]: {
                    umum: baru.umum,
                    langkah: baru.langkah,
                    dari: s[kunci]?.dari ?? row?.diubahPada ?? null,
                },
            }));
    };
    const ketikan = tulis[kunci];
    const didahului = ketikan && row && row.diubahPada !== ketikan.dari && row.diubahOleh !== me.nim;

    async function kirim(x: Teks) {
        setSibuk(true);
        const langkah = baris(x.langkah);
        const r = await postJson<{ ok: boolean }>("/api/session/brief", {
            modul: m,
            bahasa: lg,
            ringkasan: x.umum,
            langkah,
        }).catch(() => ({ ok: false }));
        setSibuk(false);
        if (!r.ok) return void window.Toast?.show(t.briefFail, "danger");
        const kosong = !x.umum.trim() && !langkah.length;
        brief.ubah((rows) => [
            ...rows.filter((y) => y.modul !== m || y.bahasa !== lg),
            ...(kosong
                ? []
                : [
                      {
                          modul: m,
                          bahasa: lg,
                          isi: { ringkasan: x.umum.trim(), langkah },
                          diubahOleh: me.nim,
                          diubahPada: new Date(jamServer()).toISOString(),
                      },
                  ]),
        ]);
        setTulis(({ [kunci]: kini, ...sisa }) => (!kini || kini === ketikan ? sisa : { ...sisa, [kunci]: kini })); // typed while saving: still unsaved
        brief.refresh();
        return true;
    }
    async function kembalikan() {
        const lama = asli;
        const urung = async () => (await kirim(lama)) && ketikan && setTulis((s) => ({ ...s, [kunci]: ketikan }));
        if (await kirim({ umum: "", langkah: "" }))
            window.Toast?.show(t.briefWasReset, "ok", { undo: () => void urung() });
    }

    const umum = isi.umum.trim()
        ? isi.umum
              .split(/\n\s*\n/)
              .map((x) => x.trim())
              .filter(Boolean)
        : bawaan;
    const bahasanya = lg;
    return (
        <>
            <div className="prbar">
                <div className="seg" role="group" aria-label={t.modul}>
                    {[1, 2, 3, 4].map((x) => (
                        <button key={x} type="button" aria-pressed={x === m} onClick={() => setM(x)}>
                            {modulLabel(x, lang)}
                        </button>
                    ))}
                </div>
                <div className="seg" role="group" aria-label={t.bahasa}>
                    {(["id", "en"] as const).map((x) => (
                        <button key={x} type="button" aria-pressed={x === lg} onClick={() => setLg(x)}>
                            {x.toUpperCase()}
                        </button>
                    ))}
                </div>
                <p className="small">
                    {row ? t.lastBy(dir.nama(row.diubahOleh), kapan(row.diubahPada, lang)) : t.briefOwn}
                </p>
            </div>
            {didahului && (
                <p className="gbanner gbanner--warn" role="status">
                    <span>{t.newer(dir.nama(row.diubahOleh))}</span>
                </p>
            )}
            <div className="grid grid-cols-1 gap-5 desktop:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <section className="card grid gap-4">
                    <Field label={t.summary}>
                        <textarea
                            rows={6}
                            lang={bahasanya}
                            readOnly={!boleh}
                            value={isi.umum}
                            onChange={(e) => ubah({ umum: e.target.value })}
                        />
                    </Field>
                    <Field label={t.steps} hint={boleh ? t.stepsHint : undefined}>
                        <textarea
                            rows={7}
                            lang={bahasanya}
                            readOnly={!boleh}
                            value={isi.langkah}
                            onChange={(e) => ubah({ langkah: e.target.value })}
                        />
                    </Field>
                    {boleh && (
                        <div className="endrow">
                            <p className="small" role="status">
                                {belum.length > 0 &&
                                    t.unsaved(
                                        belum
                                            .map(
                                                (k) =>
                                                    `${modulLabel(Number(k[0]), lang)} (${k.slice(2).toUpperCase()})`,
                                            )
                                            .join(", "),
                                    )}
                            </p>
                            <span className="acts">
                                {row && (
                                    <button
                                        type="button"
                                        className="btn"
                                        disabled={sibuk}
                                        onClick={() => void kembalikan()}
                                    >
                                        {t.briefReset}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className="btn btn--primary"
                                    disabled={sibuk || !tulis[kunci]}
                                    aria-busy={sibuk || undefined}
                                    onClick={() =>
                                        void kirim(isi).then((ok) => ok && window.Toast?.show(t.briefSaved, "ok"))
                                    }
                                >
                                    {t.briefSave}
                                </button>
                            </span>
                        </div>
                    )}
                </section>
                <section className="card" aria-labelledby="bp-h">
                    <div className="card__head">
                        <div>
                            <h2 id="bp-h">{t.preview}</h2>
                            <p className="small">{t.previewSub}</p>
                        </div>
                    </div>
                    <div className="brief__card" lang={bahasanya}>
                        <p className="eyebrow">
                            {modulLabel(m, lg)} · {MODUL_NAMA[m]}
                        </p>
                        {umum.map((x, i) => (
                            <p key={i}>{x}</p>
                        ))}
                        {baris(isi.langkah).length > 0 && (
                            <ol>
                                {baris(isi.langkah).map((x, i) => (
                                    <li key={i}>{x}</li>
                                ))}
                            </ol>
                        )}
                    </div>
                </section>
            </div>
        </>
    );
}
