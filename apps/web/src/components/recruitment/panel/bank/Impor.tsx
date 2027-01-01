/** Impor Soal: one .md file, checked as soon as it is chosen (a dry run on the server), then the clean questions are saved. Live Coding has its own action, sample and words. */
import { useState } from "react";
import type { Lang } from "../../../../lib/kelas";
import type { ImportItem, ImportResponse } from "../../../../lib/recruitment/bank-api";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import { FileDrop } from "../../../ui/Controls";
import { NOUN, Paged } from "../../../ui/Pager";
import Badge from "../../../ui/Badge";
import Dialog from "../../../ui/Dialog";
import Field from "../../../ui/Field";
import { BK } from "../tes/bank/bankStrings";
import { SAMPLE_PROBLEM_MD } from "../tes/bank/problemSample";
import { PR } from "../tes/bank/problemStrings";
import { BW } from "./bankKata";

/** The small sample file Impor offers: one question of two formats, in the syntax the dry run reads. */
const SAMPLE_MD = `---
part: logika
lang: cpp
format: single
title: Contoh pilihan tunggal
status: draft
---
Berapa angka yang tercetak di Serial Monitor?

\`\`\`cpp
int a = 3;
int b = a * 2 + 1;
Serial.println(b);
\`\`\`

- [ ] 6
- [x] 7
- [ ] 9
- [ ] 3

---
part: fitb
lang: cpp
format: fitb
title: Contoh isi celah
status: draft
blanks:
  1: { accept: ["OUTPUT"] }
  2: { accept: ["HIGH", "1"] }
---
Lengkapi sketsa yang menyalakan LED.

\`\`\`cpp
void setup() {
  pinMode(2, __(1)__);
  digitalWrite(2, __(2)__);
}

void loop() {}
\`\`\`
`;

const MAKS = 2_500_000;
const NADA = { create: "ok", update: "accent", same: "muted", error: "danger" } as const;

export function unduhContoh(lang: Lang, live: boolean) {
    const url = URL.createObjectURL(new Blob([live ? SAMPLE_PROBLEM_MD : SAMPLE_MD], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = live ? PR[lang].sampleName : BK[lang].sampleName;
    a.click();
    URL.revokeObjectURL(url);
}

export default function Impor({
    lang,
    live,
    onClose,
    onDone,
}: {
    lang: Lang;
    live: boolean;
    onClose(): void;
    onDone(): void;
}) {
    const t = BK[lang],
        p = PR[lang],
        w = BW[lang].impor,
        aksi = live ? "problem-import" : "bank-import";
    const [file, setFile] = useState<{ nama: string; teks: string } | null>(null);
    const [hasil, setHasil] = useState<ImportResponse | null>(null);
    const [sibuk, setSibuk] = useState<"" | "periksa" | "impor">("");
    const [catatan, setCatatan] = useState("");
    const [gagal, setGagal] = useState("");
    const kata = (kode: string) =>
        kode === "terlalu_besar" ? t.importTooBig : ((live ? p.err : t.err)[kode] ?? t.err.other);

    async function periksa(f: { nama: string; teks: string }) {
        setFile(f);
        setHasil(null);
        setGagal("");
        setSibuk("periksa");
        const r = await recPost<ImportResponse>(aksi, { text: f.teks, dry: true });
        setSibuk("");
        if (isFail(r)) return setGagal(kata(r.kode));
        if (!r.items.length) return setGagal(t.importEmpty);
        setHasil(r);
    }
    async function impor() {
        setGagal("");
        setSibuk("impor");
        const r = await recPost<ImportResponse>(aksi, {
            text: file!.teks,
            dry: false,
            ...(!live && catatan.trim() ? { note: catatan.trim() } : {}),
        });
        setSibuk("");
        if (isFail(r)) return setGagal(kata(r.kode));
        window.Toast?.show(t.importDone(r.counts.create + r.counts.update, r.counts.error), "ok");
        onDone();
        onClose();
    }

    const n = hasil ? hasil.counts.create + hasil.counts.update : 0;
    const nama = {
        create: t.importNew,
        update: t.importUpdate,
        same: t.importSame,
        error: t.importSkipped,
    };
    const salah = (it: ImportItem) =>
        it.errors.map(
            (e) =>
                `${t.importLine(e.line)}: ${live ? (p.importErr[e.kode] ?? p.field[e.kode] ?? e.kode) : t.importErr(e.kode)}${e.detail ? ` (${e.detail})` : ""}`,
        );
    const daftar = (items: ImportItem[], id: string) => (
        <Paged items={items} id={id} size={10} noun={NOUN[lang].soal} lang={lang}>
            {(xs) => (
                <ul className="pan-baris pan-impor__l">
                    {xs.map((it) => (
                        <li key={it.index}>
                            <span>
                                <b>{it.title || w.tanpaJudul}</b>
                                {salah(it).map((e, i) => (
                                    <small key={i}>{e}</small>
                                ))}
                            </span>
                            <Badge tone={NADA[it.action]}>{nama[it.action]}</Badge>
                        </li>
                    ))}
                </ul>
            )}
        </Paged>
    );
    const tolak = hasil?.items.filter((it) => it.action === "error") ?? [];
    return (
        <Dialog
            open
            size="wide"
            onClose={onClose}
            tahan={() => sibuk === "impor"}
            title={t.importTitle}
            sub={w.isi}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={() => unduhContoh(lang, live)}>
                        {t.importSample}
                    </button>
                    <button type="button" className="btn" disabled={sibuk === "impor"} onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!n || !!sibuk}
                        aria-busy={sibuk === "impor" || undefined}
                        onClick={() => void impor()}
                    >
                        {hasil && !n ? t.importNone : n ? t.importRun(n) : t.import}
                    </button>
                </>
            }
        >
            <div className="pan-impor">
                <FileDrop
                    accept={[".md", "text/markdown", "text/plain"]}
                    maxBytes={MAKS}
                    kinds={t.importKinds}
                    lang={lang}
                    busy={!!sibuk}
                    compact={!!file}
                    dropLabel={t.importPick}
                    onFile={(f) => void f.text().then((teks) => periksa({ nama: f.name, teks }))}
                />
                {file && (
                    <p role="status">
                        <b>{file.nama}</b>
                        <span className="small">
                            {sibuk === "periksa"
                                ? w.periksa
                                : hasil &&
                                  w.hasil(
                                      hasil.counts.create,
                                      hasil.counts.update,
                                      hasil.counts.same,
                                      hasil.counts.error,
                                  )}
                        </span>
                    </p>
                )}
                {gagal && (
                    <div className="gbanner gbanner--warn" role="alert">
                        <p>{gagal}</p>
                        {file && !hasil && (
                            <button type="button" className="btn btn--small" onClick={() => void periksa(file)}>
                                {w.periksaLagi}
                            </button>
                        )}
                    </div>
                )}
                {tolak.length > 0 && (
                    <section>
                        <h3>{w.ditolak}</h3>
                        {daftar(tolak, "impor-tolak")}
                    </section>
                )}
                {hasil && (
                    <details className="pan-lipat">
                        <summary>{w.semua}</summary>
                        {daftar(hasil.items, "impor-semua")}
                    </details>
                )}
                {n > 0 && !live && (
                    <Field label={t.importNote} hint={t.importNoteHelp}>
                        <input value={catatan} maxLength={300} onChange={(e) => setCatatan(e.target.value)} />
                    </Field>
                )}
                {hasil && <p className="small">{live ? p.importFoot : t.importFoot}</p>}
            </div>
        </Dialog>
    );
}
