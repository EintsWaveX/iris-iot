/** /recruitment for everybody without a journey of their own: what Oprec is, the way in (the form is outside IRIS), and an Asisten's door to the panel (mockup 13, tamu and ditutup). */
import { ArrowSquareOutIcon, FileTextIcon } from "@phosphor-icons/react";
import { href } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { bukaAkun } from "../../../lib/recruitment/client";
import type { DocRules } from "../../../lib/recruitment/doc-rules";
import { gateClosesAt, gateOpen, tanggalWib } from "../../../lib/recruitment/gates";
import type { RecEvent } from "../../../lib/recruitment/types";
import Badge from "../../ui/Badge";
import { REC } from "../recruitmentStrings";
import { tgl } from "../waktu";
import { CAAS } from "./caasStrings";

/** `siapa`: a guest, a CaAs account this edition does not know, an Asisten, or Panitia. */
export default function Tamu({
    lang,
    events,
    rules,
    daftar: tautan,
    now,
    siapa,
}: {
    lang: Lang;
    events: RecEvent[];
    rules: DocRules;
    /** The links of Panitia, Pendaftaran; an empty one is no button */ daftar?: {
        formulir: string;
        grupLine: string;
    };
    now: Date;
    siapa: "tamu" | "asing" | "asisten" | "panitia";
}) {
    const t = CAAS[lang].tamu;
    const staf = siapa === "asisten" || siapa === "panitia";
    const daftar = events.filter((e) => e.gates.includes("daftar"));
    const mulai = daftar.reduce<string | null>((m, e) => (m && m <= e.startsOn ? m : e.startsOn), null);
    const buka = gateOpen(events, "daftar", now);
    const tutup = gateClosesAt(events, "daftar", now);
    // The gate closes at midnight after the last day: that day is the one to name.
    const akhir = tutup
        ? tanggalWib(new Date(Date.parse(tutup) - 1)).tanggal
        : daftar.reduce<string | null>((m, e) => (m && m >= e.endsOn ? m : e.endsOn), null);
    const nanti = !buka && !!mulai && tanggalWib(now).tanggal < mulai;
    const perlu = rules.docs.filter((d) => rules.required.includes(d.kind));
    const awal = events.reduce<string | null>((m, e) => (m && m <= e.startsOn ? m : e.startsOn), null);

    return (
        <section className="rk-hero" aria-labelledby="pb-h">
            <div>
                <h1 id="pb-h">{staf ? t.staf : t.judul}</h1>
                <p className="eyebrow">{REC[lang].eyebrow}</p>
                <p className="rk-hero__isi">{staf ? t.ledeStaf : awal && t.lede(tgl(awal, lang))}</p>
                {siapa === "panitia" && (
                    <a className="btn btn--primary btn--lg" href={href(lang, "/recruitment/panel")}>
                        {t.panel}
                    </a>
                )}
            </div>
            {!staf && (
                <div className="card rk-daftar">
                    {(buka || nanti || akhir) && (
                        <p className="rk-daftar__w small">
                            <Badge tone={buka ? "ok" : "muted"}>{buka ? t.dibuka : nanti ? t.belum : t.ditutup}</Badge>
                            {buka
                                ? t.sampai(tgl(akhir!, lang))
                                : nanti
                                  ? t.mulai(tgl(mulai!, lang))
                                  : t.sejak(tgl(akhir!, lang))}
                        </p>
                    )}
                    <h2>
                        {siapa === "asing"
                            ? t.bukanCaas
                            : buka || nanti
                              ? tautan?.formulir
                                  ? t.form
                                  : t.lewatPanitia
                              : t.sudah}
                    </h2>
                    <p className="small">
                        {siapa === "asing"
                            ? t.bukanCaasIsi
                            : buka || nanti
                              ? t.siapkan(perlu.length, Math.max(...perlu.map((d) => d.maxMb)))
                              : t.sudahIsi}
                    </p>
                    {(buka || nanti) && siapa === "tamu" && (
                        <ul className="rk-perlu">
                            {perlu.map((d) => (
                                <li key={d.kind}>
                                    <FileTextIcon aria-hidden="true" />
                                    {lang === "id" ? d.label.id : d.label.en}
                                </li>
                            ))}
                        </ul>
                    )}
                    <div className="acts">
                        {buka && tautan?.formulir && (
                            <a
                                className="btn btn--primary"
                                href={tautan.formulir}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                <ArrowSquareOutIcon aria-hidden="true" />
                                {t.form}
                            </a>
                        )}
                        {!buka && siapa === "tamu" && (
                            <button type="button" className="btn btn--primary" onClick={() => bukaAkun()}>
                                {t.masuk}
                            </button>
                        )}
                        {tautan?.grupLine && (
                            <a className="btn" href={tautan.grupLine} target="_blank" rel="noopener noreferrer">
                                {t.line}
                            </a>
                        )}
                    </div>
                    {buka && siapa === "tamu" && (
                        <p className="small">
                            {t.punya}{" "}
                            <button type="button" className="linkbtn" onClick={() => bukaAkun()}>
                                {t.masuk}
                            </button>
                        </p>
                    )}
                </div>
            )}
        </section>
    );
}
