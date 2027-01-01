/** What the sheets of Wawancara and Mengajar share around their content: before it is there, how the saving goes, the CaAs's files. */
import { FileTextIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/kelas";
import type { IvSheetResponse } from "../../../../../../lib/recruitment/iv-client";
import Menu from "../../../../../reports/home/Menu";
import StateView from "../../../../../v2/StateView";
import { wib } from "../../../jadwal/bantu";
import { IV, bi } from "../../ivStrings";
import { LM } from "../../lembarStrings";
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

export function Berkas({ lang, files }: { lang: Lang; files: IvSheetResponse["files"] }) {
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
