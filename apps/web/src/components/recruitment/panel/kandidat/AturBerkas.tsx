/**
 * Atur Berkas (mockup 14): which documents a CaAs sends, in which order, which are required, which are typed instead of a PDF, and the one
 * largest size. Saved as the "docs" setting; the CaAs's page, the drawer and Tambah CaAs read the same list. A new row takes a key not in the
 * list yet (a default that was removed first, then the spares of DOC_SPARE): the key is what an upload is stored under.
 */
import { useState } from "react";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { dict } from "../../../../lib/app";
import { useTahanPergi } from "../../../../lib/belum-simpan";
import type { Lang } from "../../../../lib/kelas";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import { DOCS_DEFAULT, type DocSetting } from "../../../../lib/recruitment/settings";
import { DOC_SPARE } from "../../../../lib/recruitment/types";
import BelumDisimpan from "../../../schedule/v2/BelumDisimpan";
import Dialog from "../../../v2/Dialog";
import Stepper from "../../../v2/Stepper";
import { useRevealAdded } from "../../ui/useRevealAdded";
import { LACI } from "../caas/laciStrings";

const T = dict({
  id: {
    title: "Atur Berkas",
    desc: "Berkas yang dikirim CaAs. Hanya Admin dan Ketua yang bisa mengubah; tiap perubahan tercatat.",
    sizeTitle: "Ukuran PDF paling besar",
    sizeHint: "Berlaku untuk semua berkas.",
    add: "Tambah Berkas",
    name: "Nama berkas",
    required: "Wajib",
    typed: "Diketik",
    typedHint: "Berkas yang diketik tidak punya PDF, jadi tidak pernah wajib diupload.",
    up: (n: string) => `Naikkan ${n}`,
    down: (n: string) => `Turunkan ${n}`,
    del: (n: string) => `Hapus ${n}`,
    removed: (n: string) => `${n} dihapus dari daftar. Berkas yang sudah masuk tetap tersimpan.`,
    reset: "Kembali ke Bawaan",
    save: "Simpan",
    noName: "Isi nama berkasnya dulu.",
    saved: "Daftar berkas disimpan.",
    list: "Daftar berkas",
  },
  en: {
    title: "Set the Documents",
    desc: "The documents a CaAs sends. Only Admin and the Ketua can change them; every change is logged.",
    sizeTitle: "Largest PDF",
    sizeHint: "Applies to every document.",
    add: "Add a Document",
    name: "Document name",
    required: "Required",
    typed: "Typed",
    typedHint: "A typed document has no PDF, so an upload is never required.",
    up: (n: string) => `Move ${n} up`,
    down: (n: string) => `Move ${n} down`,
    del: (n: string) => `Delete ${n}`,
    removed: (n: string) => `${n} removed from the list. Files already sent stay.`,
    reset: "Back to the Default",
    save: "Save",
    noName: "Fill in the document's name first.",
    saved: "Document list saved.",
    list: "The document list",
  },
  zh: {
    title: "设置材料",
    desc: "CaAs 需要提交的材料。只有管理员和组长可以修改，每次修改都有记录。",
    sizeTitle: "PDF 大小上限",
    sizeHint: "适用于所有材料。",
    add: "添加材料",
    name: "材料名称",
    required: "必需",
    typed: "手动填写",
    typedHint: "手动填写的材料没有 PDF，因此不会要求上传。",
    up: (n: string) => `上移${n}`,
    down: (n: string) => `下移${n}`,
    del: (n: string) => `删除${n}`,
    removed: (n: string) => `已从列表移除${n}。已提交的文件会保留。`,
    reset: "恢复默认",
    save: "保存",
    noName: "请先填写材料名称。",
    saved: "材料列表已保存。",
    list: "材料列表",
  },
});
const BARU = { id: "Berkas baru", en: "New document" };

export default function AturBerkas({
  lang,
  docs,
  onClose,
  onSaved,
}: {
  lang: Lang;
  docs: DocSetting[];
  onClose(): void;
  onSaved(): void;
}) {
  const t = T[lang],
    l = lang === "id" ? "id" : "en";
  // What was saved when it opened: a colleague's save meanwhile does not move the rows under the hand.
  const [awal] = useState(docs);
  const [rows, setRows] = useState(awal);
  const mb = rows[0].maxMb;
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [tanya, setTanya] = useState(false);
  const added = useRevealAdded(rows.length);
  const kotor = JSON.stringify(rows) !== JSON.stringify(awal);
  useTahanPergi(kotor);

  const ubah = (i: number, p: Partial<DocSetting>) =>
    setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));
  // A name typed here is this language's; the other one follows only while nobody has named it.
  const namai = (i: number, v: string) => {
    const lama = rows[i].label,
      lain = l === "id" ? "en" : "id";
    ubah(i, {
      label: {
        ...lama,
        [l]: v,
        ...((lama[lain] === BARU[lain] || lama[lain] === lama[l]) && { [lain]: v }),
      },
    });
  };
  const geser = (i: number, d: -1 | 1) =>
    setRows((r) => {
      const n = [...r];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });
  const hapus = (i: number) => {
    const x = rows[i];
    setRows((r) => r.filter((_, j) => j !== i));
    window.Toast?.show(t.removed(x.label[l]), "info", {
      undo: () =>
        setRows((r) =>
          r.some((y) => y.kind === x.kind)
            ? r
            : [...r.slice(0, i), { ...x, maxMb: r[0].maxMb }, ...r.slice(i)],
        ),
    });
  };
  const sisa = [...DOCS_DEFAULT.map((d) => d.kind), ...DOC_SPARE].filter(
    (k) => !rows.some((r) => r.kind === k),
  );
  const tambah = () => {
    const kind = sisa[0];
    added.ask();
    setRows((r) => [
      ...r,
      {
        ...(DOCS_DEFAULT.find((d) => d.kind === kind) ?? {
          kind,
          label: BARU,
          required: false,
          mode: "pdf" as const,
        }),
        maxMb: mb,
      },
    ]);
  };

  async function simpan() {
    if (rows.some((r) => !r.label[l].trim())) {
      setTanya(false);
      return setGalat(t.noName);
    }
    setGalat(null);
    if (!kotor) return onClose();
    setSibuk(true);
    const value = rows.map((r) => ({
      ...r,
      label: {
        id: r.label.id.trim() || r.label.en.trim(),
        en: r.label.en.trim() || r.label.id.trim(),
      },
    }));
    const res = await recPost<{ ok: true }>("setting-save", { key: "docs", value });
    setSibuk(false);
    setTanya(false);
    if (isFail(res)) return setGalat(res.kode === "offline" ? LACI[lang].putus : LACI[lang].gagal);
    window.Toast?.show(t.saved, "ok");
    onSaved();
    onClose();
  }

  return (
    <>
      <Dialog
        open
        size="wide"
        onClose={onClose}
        tahan={() => sibuk || (kotor && (setTanya(true), true))}
        title={t.title}
        sub={t.desc}
        lang={lang}
        actions={
          <>
            <button
              type="button"
              className="btn dlg__left"
              disabled={sibuk || JSON.stringify(rows) === JSON.stringify(DOCS_DEFAULT)}
              onClick={() => setRows(DOCS_DEFAULT)}
            >
              {t.reset}
            </button>
            <button
              type="button"
              className="btn"
              disabled={sibuk}
              onClick={() => (kotor ? setTanya(true) : onClose())}
            >
              {LACI[lang].batal}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={sibuk}
              aria-busy={sibuk || undefined}
              onClick={() => void simpan()}
            >
              {t.save}
            </button>
          </>
        }
      >
        <div className="ed__row">
          <span className="pan-grup">
            <b>{t.sizeTitle}</b>
            <span className="small">{t.sizeHint}</span>
          </span>
          <Stepper
            lang={lang}
            value={mb}
            min={1}
            max={25}
            unit="MB"
            onChange={(maxMb) => setRows((r) => r.map((x) => ({ ...x, maxMb })))}
          />
        </div>
        <ol className="pan-dok" ref={added.ref as React.Ref<HTMLOListElement>}>
          {rows.map((r, i) => {
            const nama = r.label[l],
              diketik = r.mode === "typed";
            return (
              <li key={r.kind} data-item="">
                <input
                  value={nama}
                  maxLength={40}
                  aria-label={t.name}
                  onChange={(e) => namai(i, e.target.value)}
                />
                <label className="switch">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={r.required && !diketik}
                    disabled={diketik}
                    aria-label={`${t.required}: ${nama}`}
                    onChange={(e) => ubah(i, { required: e.target.checked })}
                  />
                  <span>{t.required}</span>
                </label>
                <label className="switch">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={diketik}
                    aria-label={`${t.typed}: ${nama}`}
                    onChange={(e) =>
                      ubah(
                        i,
                        e.target.checked ? { mode: "typed", required: false } : { mode: "pdf" },
                      )
                    }
                  />
                  <span>{t.typed}</span>
                </label>
                <span className="acts">
                  <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    aria-label={t.up(nama)}
                    disabled={i === 0}
                    onClick={() => geser(i, -1)}
                  >
                    <ArrowUpIcon aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    aria-label={t.down(nama)}
                    disabled={i === rows.length - 1}
                    onClick={() => geser(i, 1)}
                  >
                    <ArrowDownIcon aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    aria-label={t.del(nama)}
                    disabled={rows.length === 1}
                    onClick={() => hapus(i)}
                  >
                    <TrashIcon aria-hidden="true" />
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
        <div className="ed__row">
          <button type="button" className="btn" disabled={!sisa.length} onClick={tambah}>
            <PlusIcon aria-hidden="true" />
            {t.add}
          </button>
          {rows.some((r) => r.mode === "typed") && <span className="small">{t.typedHint}</span>}
        </div>
        {galat && (
          <p className="fld__error" role="alert">
            {galat}
          </p>
        )}
      </Dialog>
      {tanya && (
        <BelumDisimpan
          lang={lang}
          body={LACI[lang].belumTersimpan(t.list)}
          busy={sibuk}
          onStay={() => setTanya(false)}
          onDiscard={onClose}
          onSave={() => void simpan()}
        />
      )}
    </>
  );
}
