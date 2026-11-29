/**
 * One CaAs's interview (Wawancara) from a Cutting row: what the examiners' sheets say, the Lembar as a PDF to
 * download and share, the sheet itself to read right here, and a jump to the Wawancara part of the panel with a
 * way back. Built from the Penilaian data (the same rows and the same Rincian), so it never disagrees with it.
 * Only the Ketua, Akademik and Admin hold Penilaian; anyone else is told so.
 */
import { useState } from "react";
import { ArrowSquareOutIcon, DownloadSimpleIcon, EyeIcon } from "@phosphor-icons/react";
import Drawer from "../../../ui/Drawer";
import Skeleton from "../../../ui/Skeleton";
import { useIvNilai } from "../../../../lib/recruitment/iv-client";
import type { Lang } from "../../../../lib/kelas";
import { CW } from "./cutWhyStrings";
import { IV } from "../iv/ivStrings";
import { PN } from "../iv/penilaianStrings";
import Lembar from "../iv/Lembar";
import { unduhLembarPdf } from "../iv/lembarPdf";
import { Marks, Rincian, Verd, absent, dayShort, f1, hm } from "../iv/Penilaian";

export default function WawancaraDrawer({
  lang,
  id,
  nama,
  nim,
  onClose,
  onGo,
}: {
  lang: Lang;
  id: number;
  /** From the Cutting row, so the header is there before the data is */
  nama: string;
  nim: string;
  onClose: () => void;
  /** Jump to the Wawancara part of the panel with this CaAs's sheet open (and a way back to Cutting) */
  onGo: () => void;
}) {
  const t = CW[lang];
  const w = t.waw;
  const p = PN[lang];
  const nilai = useIvNilai("wawancara");
  const [busy, setBusy] = useState(false);
  const [lihat, setLihat] = useState(false);
  const d = nilai.data;
  const penuh = d && !("mine" in d) ? d : null;
  const r = penuh?.rows.find((x) => x.id === id) ?? null;

  async function unduh() {
    if (!penuh || !r || busy) return;
    setBusy(true);
    let ok = false;
    try {
      ok = await unduhLembarPdf(r, penuh, "wawancara", lang);
    } catch {
      ok = false;
    }
    setBusy(false);
    if (!ok) window.Toast?.show(w.pdfFail, "danger");
  }

  const where =
    r?.room && r.startsAt ? `${r.room} · ${dayShort(r.startsAt, lang)} ${hm(r.startsAt)}` : null;
  const adaLembar = !!r && r.sheets.length > 0;
  const k = IV(lang).nilai;

  return (
    <>
      <Drawer
        open
        onOpenChange={(o) => !o && onClose()}
        title={nama}
        description={[w.heading, nim, where].filter(Boolean).join(" · ")}
        storeKey="rec-cutting-waw"
        size="wide"
        minWidth={440}
        closeLabel={t.close}
        resizeLabel={t.resize}
      >
        <div className="cwd">
          {!d ? (
            <Skeleton height={260} label={w.loading} />
          ) : !penuh ? (
            <p className="empty-note">{w.noRight}</p>
          ) : !r ? (
            <p className="empty-note">{w.notFound}</p>
          ) : (
            <>
              <section className="cwd__sec cwd__sec--first" aria-label={w.actions}>
                <div className="cwd__sechead">
                  <h4 className="label-caps">{w.actions}</h4>
                  <span className="hint">{w.sheetsIn(r.sheets.length, r.expected)}</span>
                </div>
                <div className="cwd__acts">
                  <div className="cwd__act">
                    <button
                      type="button"
                      className="btn btn--primary"
                      disabled={!adaLembar || busy}
                      aria-busy={busy || undefined}
                      onClick={() => void unduh()}
                    >
                      <DownloadSimpleIcon size={18} aria-hidden="true" />
                      <span className="btn__label">{busy ? w.downloading : w.download}</span>
                    </button>
                    <span className="hint">{adaLembar ? w.downloadHint : w.noSheets}</span>
                  </div>
                  <div className="cwd__act">
                    <button
                      type="button"
                      className="btn btn--inverse"
                      onClick={() => setLihat(true)}
                    >
                      <EyeIcon size={18} aria-hidden="true" />
                      <span className="btn__label">{w.view}</span>
                    </button>
                    <span className="hint">{w.viewHint}</span>
                  </div>
                  <div className="cwd__act">
                    <button type="button" className="btn btn--ghost" onClick={onGo}>
                      <ArrowSquareOutIcon size={18} aria-hidden="true" />
                      <span className="btn__label">{w.go}</span>
                    </button>
                    <span className="hint">{w.goHint}</span>
                  </div>
                </div>
              </section>

              <section className="cwd__sec">
                <div className="cwd__sechead">
                  <h4 className="label-caps">{w.summary}</h4>
                </div>
                <dl className="cwd__facts">
                  <div className="cwd__fact">
                    <dt>{p.cols.mean}</dt>
                    <dd>
                      <b className="num">{f1(r.mean, lang)}</b>
                    </dd>
                  </div>
                  <div className="cwd__fact">
                    <dt>{p.cols.gap}</dt>
                    <dd>
                      {r.spread === null ? (
                        <span className="hint">-</span>
                      ) : (
                        <span className="num">{r.spread}</span>
                      )}
                    </dd>
                  </div>
                  <div className="cwd__fact">
                    <dt>{p.cols.verdict}</dt>
                    <dd>
                      <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                        <Verd r={r} lang={lang} />
                        <Marks r={r} lang={lang} />
                      </span>
                    </dd>
                  </div>
                  <div className="cwd__fact">
                    <dt>{p.cols.tes}</dt>
                    <dd>
                      {r.total === null ? (
                        <span className="hint">-</span>
                      ) : (
                        <span className="num">{r.total}</span>
                      )}
                    </dd>
                  </div>
                </dl>
                {absent(r) && <p className="hint">{p.absentBadge}</p>}
              </section>

              {r.detail.length > 0 && (
                <section className="cwd__sec">
                  <div className="cwd__sechead">
                    <h4 className="label-caps">{w.detail}</h4>
                    <span className="hint">{k.cut(penuh.cut[0], penuh.cut[1])}</span>
                  </div>
                  <Rincian r={r} d={penuh} me={penuh.me} lang={lang} stage="wawancara" />
                </section>
              )}
            </>
          )}
        </div>
      </Drawer>
      {lihat && (
        <Lembar
          lang={lang}
          stage="wawancara"
          id={id}
          key={`waw-${id}`}
          lihat
          onClose={() => setLihat(false)}
        />
      )}
    </>
  );
}
