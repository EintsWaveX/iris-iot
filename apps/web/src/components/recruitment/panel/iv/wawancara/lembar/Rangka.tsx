/** What the sheets of Wawancara and Mengajar share around their content: before it is there, how the saving goes, its head. */
import type { ReactNode } from "react";
import { ArrowLeftIcon, FileTextIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/language";
import type { IvSheetResponse } from "../../../../../../lib/recruitment/interview/client";
import Menu from "../../../../../reports/home/Menu";
import Badge from "../../../../../ui/Badge";
import StateView from "../../../../../ui/StateView";
import { tgl } from "../../../../waktu";
import { wib } from "../../../jadwal/bantu";
import { ED, fmtEdit } from "../../editedStrings";
import { IV, bi } from "../../ivStrings";
import { LM } from "../../lembarStrings";
import { WV } from "../wawancaraStrings";
import { LB } from "./lembarKata";
import type { LembarKu } from "./useLembar";

export function Muat({ lang, s }: { lang: Lang; s: LembarKu }) {
    const t = LB[lang],
        k = s.alasan === "tanpa_hak" ? "tanpa_hak" : "lain";
    return (
        <div className="pan-kosong pan-lw__gagal">
            {s.alasan ? (
                <StateView kind="forbidden" title={t.tutupGagal[k]} body={t.tutupGagalIsi[k]} />
            ) : s.galat ? (
                <StateView kind="error" title={t.gagalMuat} body={t.gagalMuatIsi} />
            ) : (
                <StateView kind="loading" title={t.muat} />
            )}
        </div>
    );
}

/** How the saving goes, in words; null: nothing was written from here yet. */
export function statusSimpan(lang: Lang, s: LembarKu): string | null {
    const w = IV(lang);
    if (s.keadaan === "ditolak") return w.err[s.alasan ?? ""] ?? LB[lang].gagal;
    if (s.keadaan === "gagal") return w.sheet.saveFail;
    if (s.teman) return w.sheet.partner;
    if (s.keadaan === "menyimpan") return w.sheet.saving;
    return s.saat ? LM[lang].saved(wib(new Date(s.saat).toISOString()).jam) : null;
}

function Berkas({ lang, files }: { lang: Lang; files: IvSheetResponse["files"] }) {
    const L = LM[lang];
    return (
        <Menu label={L.files} icon={<FileTextIcon aria-hidden="true" />} align="end">
            {(tutupMenu) =>
                files.length ? (
                    files.map((f) => (
                        <a
                            key={f.id}
                            className="menu11__i"
                            href={`/api/recruitment/berkas?id=${f.id}`}
                            target="_blank"
                            rel="noreferrer"
                            onClick={tutupMenu}
                        >
                            <span>{bi(f.label, lang)}</span>
                        </a>
                    ))
                ) : (
                    <p className="small m-0 py-2 px-3">{L.filesNone}</p>
                )
            }
        </Menu>
    );
}

export const SheetBack = ({ label, onClick }: { label: string; onClick(): void }) => (
    <button type="button" className="btn btn--ghost pan-ivbalik" onClick={onClick}>
        <ArrowLeftIcon aria-hidden="true" />
        {label}
    </button>
);

/** Who the sheet is about, where and when, and who examines; `marks` stand before the examiners, the buttons are the children. */
export function SheetHead(p: { lang: Lang; d: IvSheetResponse; marks: ReactNode; children: ReactNode }) {
    const { lang, d } = p;
    return (
        <header className="pan-lw__kepala">
            <div>
                <h2>{d.candidate.nama}</h2>
                <p className="small pan-lw__siapa">
                    {[
                        d.candidate.kode ?? d.candidate.nim,
                        d.candidate.kelas,
                        ...(d.slot
                            ? [
                                  d.slot.room,
                                  `${tgl(wib(d.slot.startsAt).tanggal, lang)}, ${WV[lang].jam(wib(d.slot.startsAt).jam, wib(d.slot.endsAt).jam)}`,
                              ]
                            : [LB[lang].tanpaJadwal]),
                    ].join(" · ")}
                </p>
                <p className="flex flex-wrap items-center gap-2 mt-1">
                    {p.marks}
                    {d.pair.map((x) => (
                        <Badge key={x.nim} tone={x.nim === d.me ? "accent" : "muted"}>
                            {x.kode}
                        </Badge>
                    ))}
                    {d.mine.editedAt && (
                        <span className="small">
                            {ED[lang].mark(fmtEdit(d.mine.editedAt, lang), d.mine.edits || 1)}
                        </span>
                    )}
                </p>
            </div>
            <div className="flex flex-wrap items-start gap-3">
                <Berkas lang={lang} files={d.files} />
                {p.children}
            </div>
        </header>
    );
}
