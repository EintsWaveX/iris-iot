/**
 * One candidate's whole picture inside Cutting (3 Nov 2026), so nobody has to go to Kandidat, Berkas or
 * Penilaian to see why a row sits where it does: the reasons in plain words, Berkas, attendance, the stages
 * before, the examiners' sheets, who proposed what and when, and the notes. The Lolos / Tahan / Gagal buttons
 * are right here, and Prev / Next (also J / K and the arrow keys) walk the list as it is filtered now.
 *
 * Laid out in sections (28 Nov 2026): a band that stays in view with where the candidate stands now, a menu of
 * six sections (Ringkasan, Berkas, Kehadiran, the stage's own result, Catatan, Riwayat), and a row of jumps to
 * the other stages' parts of the panel, each with a way back here.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowSquareOutIcon, ArrowUpRightIcon } from "@phosphor-icons/react";
import Drawer from "../../../ui/Drawer";
import Pill from "../../../ui/Pill";
import TabLine, { type TabItem } from "../../../ui/TabLine";
import { Stepper } from "../../../ui/Controls";
import type { Lang } from "../../../../lib/kelas";
import { isFail, recPost, useRecCutDetail } from "../../../../lib/recruitment/client";
import { reasonsOf, type ReasonKey } from "../../../../lib/recruitment/cutting";
import { tanggalWib } from "../../../../lib/recruitment/gates";
import type {
  CutDetailResponse,
  CutRowView,
  CutStage,
  Proposal,
} from "../../../../lib/recruitment/types";
import { S2 } from "../../s2Strings";
import { tgl } from "../../shared";
import { CW } from "./cutWhyStrings";
import { LabelPill } from "../iv/CatatanKhusus";
import { CK } from "../iv/catatanStrings";
import { ED, fmtEdit } from "../iv/editedStrings";
import TesResult from "./TesResult";
import { RB } from "../rollback/rollbackStrings";
import ReasonTags from "./ReasonTags";
import { IK_STAGE } from "./stageIcons";
import Skeleton from "../../../ui/Skeleton";

type Tab = "ringkasan" | "berkas" | "hadir" | "hasil" | "catatan" | "riwayat";

const stamp = (iso: string, lang: Lang) => {
  const w = tanggalWib(new Date(iso));
  return `${tgl(w.tanggal, lang)}, ${w.jam}`;
};

/** A key press that belongs to a text field never walks the list. */
const typing = (el: EventTarget | null) => {
  const n = el as HTMLElement | null;
  if (!n || !n.tagName) return false;
  return (
    ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(n.tagName) ||
    n.isContentEditable ||
    !!n.closest("[role=separator]")
  );
};

function Sec({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="cwd__sec">
      <div className="cwd__sechead">
        <h4 className="label-caps">{title}</h4>
        {hint && <span className="hint">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function Fact({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="cwd__fact">
      <dt>{k}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export default function CuttingDrawer({
  lang,
  stage,
  id,
  list,
  total,
  rankOf,
  passN,
  ivStage,
  skala,
  can,
  locked,
  paused = false,
  onId,
  onClose,
  onPropose,
  onNote,
  onJump,
  canJump,
  onWawancara,
  rollback = false,
  onRolled,
}: {
  lang: Lang;
  stage: CutStage;
  id: number;
  /** The rows in the order and filter the page shows now: what Prev and Next walk */
  list: CutRowView[];
  /** Everyone on the board */
  total: number;
  /** A row's place on the whole board (1-based, in score order) */
  rankOf: (id: number) => number;
  passN: number | null;
  ivStage: boolean;
  skala: number;
  /** May propose: holds the right and the stage is not locked */
  can: boolean;
  locked: boolean;
  /** Another drawer is open on top: J, K and the arrows belong to it */
  paused?: boolean;
  onId: (id: number) => void;
  onClose: () => void;
  onPropose: (c: CutRowView, p: Proposal) => void;
  onNote: (c: CutRowView, note: string) => void;
  /** Opens this CaAs in another stage's part of the panel, with a way back here */
  onJump: (stage: CutStage, id: number) => void;
  /** Whether the viewer may go to that stage (Berkas needs the document rights) */
  canJump: (stage: CutStage) => boolean;
  /** Wawancara board only: opens the interview drawer of this CaAs */
  onWawancara?: (id: number) => void;
  /** Holds the rollback right (cuttingLock): may seal this CaAs's opened envelope again */
  rollback?: boolean;
  onRolled?: () => void;
}) {
  const t = CW[lang];
  const s2 = S2[lang];
  const det = useRecCutDetail(stage, id);
  const d: CutDetailResponse | null = det.data;
  const i = list.findIndex((r) => r.id === id);
  const c = i >= 0 ? list[i] : null;
  const rank = rankOf(id);
  const go = (dir: number) => {
    const nx = list[i + dir];
    if (nx) onId(nx.id);
  };
  const goRef = useRef(go);
  goRef.current = go;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (pausedRef.current || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (e.key === "j" || e.key === "ArrowRight") goRef.current(1);
      else if (e.key === "k" || e.key === "ArrowLeft") goRef.current(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  // The two notes keep a draft until saved; a new candidate, or a change from someone else, resets them.
  const [panitia, setPanitia] = useState("");
  const [busy, setBusy] = useState(false);
  const serverNote = d?.candidate.panitiaNote ?? "";
  useEffect(() => setPanitia(serverNote), [serverNote, id]);
  const [cut, setCut] = useState("");
  useEffect(() => setCut(c?.note ?? ""), [c?.note, id]);

  async function simpanPanitia() {
    setBusy(true);
    const r = await recPost<{ ok: true }>("candidate-note", { id, note: panitia });
    setBusy(false);
    if (isFail(r)) return void window.Toast?.show(t.saveFail, "danger");
    window.Toast?.show(t.saved, "ok");
    det.refresh();
  }

  /** Seal this CaAs's envelope again (rollback), so they can open it once more. */
  async function segelUlang() {
    if (!c) return;
    setBusy(true);
    const r = await recPost<{ ok: true; sealed: number }>("envelope-reset", {
      stage,
      candidateId: c.id,
    });
    setBusy(false);
    if (isFail(r)) return void window.Toast?.show(RB[lang].failed, "danger");
    window.Toast?.show(RB[lang].seal.done(r.sealed), "ok");
    det.refresh();
    onRolled?.();
  }

  const reasons = c ? reasonsOf(c, { stage, ivStage, rank, passN: passN }) : [];
  const sebab = reasons.filter((r) => r.key !== "nearAbove" && r.key !== "nearBelow");
  const why: string[] = [];
  if (c && passN !== null) why.push(t.whyLine(rank, passN, rank <= passN));
  if (c && stage !== "berkas")
    why.push(c.total !== null ? t.whyScore(c.total, skala) : t.whyNoScore);
  for (const r of sebab) why.push(t.whyText[r.key as ReasonKey](r.n));
  if (!sebab.length && why.length <= 1) why.push(t.whyNone);

  const verdictOf = (v: "ok" | "fix" | null) =>
    v === "ok" ? t.verdict.ok : v === "fix" ? t.verdict.fix : t.verdict.none;
  const docs = s2.berkas.docs as Record<string, string>;

  // The menu: the stage's own result sits third, only where there is one (the test, or the examiners' sheets).
  const hasHasil = stage === "tes_tulis" || ivStage;
  const [tab, setTab] = useState<Tab>("ringkasan");
  const aktif: Tab = tab === "hasil" && !hasHasil ? "ringkasan" : tab;
  const tabs: TabItem<Tab>[] = [
    { v: "ringkasan", label: t.tabs.ringkasan },
    { v: "berkas", label: t.tabs.berkas },
    { v: "hadir", label: t.tabs.hadir },
    ...(hasHasil ? [{ v: "hasil" as const, label: s2.cut.stageName[stage] }] : []),
    {
      v: "catatan",
      label: t.tabs.catatan,
      tone: c && (c.note || c.hasPanitiaNote) ? ("warn" as const) : undefined,
    },
    { v: "riwayat", label: t.tabs.riwayat, n: d?.history.length || undefined },
  ];

  // Where this candidate can be opened: the stages behind them and this one, each with a way back here.
  const lompat = [...new Set<CutStage>([...(d?.trail.map((r) => r.stage) ?? []), stage])].filter(
    canJump,
  );
  const rowProposal = c?.proposal ?? null;
  const tone = rowProposal === "lolos" ? "ok" : rowProposal === "tahan" ? "warn" : "danger";

  const berkasSec = d && (
    <Sec title={t.berkas}>
      <dl className="cwd__facts">
        <Fact k={t.status}>{t.statusName[d.candidate.status] ?? d.candidate.status}</Fact>
        <Fact k={t.score}>
          {d.candidate.berkasScore !== null ? (
            <span className="num">{d.candidate.berkasScore}</span>
          ) : (
            <span className="hint">-</span>
          )}
        </Fact>
        <Fact k={t.ipk}>
          {d.candidate.ipk !== null ? (
            <span className="num">{d.candidate.ipk.toFixed(2)}</span>
          ) : (
            <span className="hint">-</span>
          )}
        </Fact>
        <Fact k={t.potensi}>{d.candidate.potensiCut ? t.yes : t.no}</Fact>
        <Fact k={t.revisions}>
          <span className="num">{d.candidate.revisions}</span>
        </Fact>
      </dl>
      {d.candidate.reviewNote && (
        <p className="cwd__quote">
          <b>{t.reviewNote}</b> {d.candidate.reviewNote}
        </p>
      )}
      {d.candidate.reviewedBy && d.candidate.reviewedAt && (
        <span className="hint">
          {t.reviewedBy(d.candidate.reviewedBy, stamp(d.candidate.reviewedAt, lang))}
        </span>
      )}
      {canJump("berkas") && (
        <div>
          <button
            type="button"
            className="btn btn--inverse btn--sm"
            onClick={() => onJump("berkas", id)}
          >
            <ArrowSquareOutIcon size={16} aria-hidden="true" />
            <span className="btn__label">{t.openKand}</span>
          </button>
        </div>
      )}
      {d.files ? (
        <ul className="cwd__list" aria-label={t.files}>
          {d.files.map((f) => (
            <li key={f.kind}>
              <span>{docs[f.kind] ?? f.kind}</span>
              <span className="cwd__list-v" data-v={f.verdict ?? "none"}>
                {verdictOf(f.verdict)}
                {f.replaced ? ` · ${t.replaced}` : ""}
              </span>
              {f.note && <span className="hint cwd__list-n">{f.note}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-note empty-note--sm">{t.noRight}</p>
      )}
    </Sec>
  );

  const ringkasan = (
    <>
      <section className="cwd__why" aria-label={t.why}>
        <h4 className="label-caps">{t.why}</h4>
        <ul>
          {why.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
        <span className="hint">
          {c?.proposal ? t.proposedNow(s2.cut.reason[c.proposal], c.proposedBy) : t.proposalNone}
        </span>
      </section>

      {lompat.length > 0 && (
        <Sec title={t.jumpTitle} hint={t.jumpHint}>
          <div className="cwd__jumps">
            {lompat.map((st) => {
              const Ik = IK_STAGE[st];
              const iv = st === "wawancara" || st === "mengajar" || st === "tubes";
              const nama = s2.cut.stageName[st];
              return (
                <button
                  key={st}
                  type="button"
                  className="cwd__jump"
                  data-here={st === stage ? "yes" : undefined}
                  onClick={() => onJump(st, id)}
                >
                  <Ik size={18} aria-hidden="true" />
                  <span>{iv ? t.jumpLembar(nama) : t.jumpTo(nama)}</span>
                  <ArrowUpRightIcon size={14} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </Sec>
      )}

      {!d ? (
        <Skeleton height={140} label={t.loading} />
      ) : (
        <Sec title={t.trail}>
          {d.trail.length === 0 ? (
            <p className="empty-note empty-note--sm">{t.trailNone}</p>
          ) : (
            <ul className="cwd__list">
              {d.trail.map((r) => (
                <li key={r.stage}>
                  <span>{s2.cut.stageName[r.stage]}</span>
                  <span className="num">
                    {r.score !== null ? t.trailScore(r.score, r.max) : t.trailNoScore}
                  </span>
                  {r.verdict && <span className="hint">{t.verdicts[r.verdict]}</span>}
                  <span className="cwd__list-v" data-v={r.proposal ?? "none"}>
                    {r.proposal ? t.result[r.proposal] : t.notProposed}
                  </span>
                  {canJump(r.stage) && (
                    <button
                      type="button"
                      className="iconbtn iconbtn--sm"
                      aria-label={t.trailOpen(s2.cut.stageName[r.stage])}
                      title={t.trailOpen(s2.cut.stageName[r.stage])}
                      onClick={() => onJump(r.stage, id)}
                    >
                      <ArrowUpRightIcon size={16} aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Sec>
      )}
    </>
  );

  const hadir = d && (
    <Sec title={t.hadir}>
      {d.attendance.length === 0 ? (
        <p className="empty-note empty-note--sm">{t.hadirNone}</p>
      ) : (
        <ul className="cwd__list">
          {d.attendance.map((a) => (
            <li key={`${a.title}-${a.at ?? "x"}`}>
              <span>{a.title}</span>
              {a.at ? (
                <span className="cwd__list-v" data-v="ok">
                  {t.came(tanggalWib(new Date(a.at)).jam)} ·{" "}
                  {a.via === "manual" ? t.viaManual(a.by) : t.viaQr}
                </span>
              ) : (
                <span className="cwd__list-v" data-v="fix">
                  {t.missed}
                </span>
              )}
              {a.reason && <span className="hint cwd__list-n">{a.reason}</span>}
            </li>
          ))}
        </ul>
      )}
    </Sec>
  );

  const hasil = d && (
    <>
      {stage === "tes_tulis" && d.tes !== undefined && <TesResult lang={lang} tes={d.tes} />}
      {d.iv && (
        <Sec title={t.iv}>
          {onWawancara && (
            <div>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => onWawancara(id)}
              >
                <ArrowSquareOutIcon size={16} aria-hidden="true" />
                <span className="btn__label">{t.waw.heading}</span>
              </button>
            </div>
          )}
          <dl className="cwd__facts">
            <Fact k={t.ivMean}>
              {d.iv.mean !== null ? (
                <span className="num">{Math.round(d.iv.mean)}</span>
              ) : (
                <span className="hint">-</span>
              )}
            </Fact>
            <Fact k={t.ivSpread}>
              {d.iv.spread !== null ? (
                <span className="num">{d.iv.spread}</span>
              ) : (
                <span className="hint">-</span>
              )}
            </Fact>
            <Fact k={t.ivVerdict}>
              {d.iv.verdict ? t.verdicts[d.iv.verdict] : <span className="hint">-</span>}
            </Fact>
            <Fact k={t.ivSuggested}>
              {d.iv.suggested ? t.verdicts[d.iv.suggested] : <span className="hint">-</span>}
            </Fact>
          </dl>
          {d.iv.flag && (
            <div className="rec-note">
              <span>
                <b>{CK[lang].flagChip}</b> {CK[lang].flagTip}
              </span>
            </div>
          )}
          <span className="hint">{t.ivSheets(d.iv.sheets.length, d.iv.expected)}</span>
          {d.iv.sheets
            .filter((x) => x.editedAt)
            .map((x) => (
              <span key={x.by} className="hint" data-t="warn">
                {ED[lang].line(x.by, fmtEdit(x.editedAt!, lang), x.edits || 1)}
              </span>
            ))}
          <h5 className="cwd__sub">{t.ivConcl}</h5>
          <ul className="cwd__concl">
            {d.iv.conclusions.map((q) => (
              <li key={q.label.id}>
                <b>{lang === "id" ? q.label.id : q.label.en}</b>
                <span className={q.text ? undefined : "hint"}>{q.text || t.ivNoConcl}</span>
              </li>
            ))}
          </ul>
        </Sec>
      )}
      {d.iv?.catatan && <CatatanRingkas c={d.iv.catatan} lang={lang} />}
    </>
  );

  const catatan = d && (
    <>
      <Sec title={t.panitiaNote} hint={t.panitiaHint}>
        <textarea
          className="textarea"
          rows={3}
          maxLength={2000}
          value={panitia}
          disabled={!d.candidate.canEditNote}
          aria-label={t.panitiaNote}
          onChange={(e) => setPanitia(e.target.value)}
        />
        {d.candidate.canEditNote ? (
          <div className="row">
            <button
              type="button"
              className="btn btn--inverse btn--sm"
              disabled={busy || panitia.trim() === serverNote.trim()}
              onClick={() => void simpanPanitia()}
            >
              {t.save}
            </button>
          </div>
        ) : (
          <p className="empty-note empty-note--sm">{t.noEdit}</p>
        )}
      </Sec>

      <Sec title={t.cutNote} hint={t.cutHint}>
        <textarea
          className="textarea"
          rows={2}
          maxLength={200}
          value={cut}
          disabled={!can}
          aria-label={t.cutNote}
          onChange={(e) => setCut(e.target.value)}
        />
        {can && c && (
          <div className="row">
            <button
              type="button"
              className="btn btn--inverse btn--sm"
              disabled={cut.trim() === (c.note ?? "").trim()}
              onClick={() => onNote(c, cut)}
            >
              {t.save}
            </button>
          </div>
        )}
      </Sec>

      {rollback && c?.opened && (
        <Sec title={RB[lang].drawerTitle} hint={RB[lang].drawerHint}>
          <div className="row">
            <button
              type="button"
              className="btn btn--inverse btn--sm"
              disabled={busy}
              onClick={() => void segelUlang()}
            >
              {RB[lang].candidate.sealButton}
            </button>
          </div>
        </Sec>
      )}
    </>
  );

  const riwayat = d && (
    <Sec title={t.history}>
      {d.history.length === 0 ? (
        <p className="empty-note empty-note--sm">{t.historyNone}</p>
      ) : (
        <ul className="cwd__list">
          {d.history.map((h, k) => (
            <li key={`${h.at}-${k}`}>
              <span>
                {h.proposal ? t.proposed(h.by, s2.cut.reason[h.proposal]) : t.cleared(h.by)}
              </span>
              <span className="hint">{stamp(h.at, lang)}</span>
              {h.note && <span className="hint cwd__list-n">{h.note}</span>}
            </li>
          ))}
        </ul>
      )}
    </Sec>
  );

  const panel =
    aktif === "ringkasan" ? (
      ringkasan
    ) : !d ? (
      <Skeleton height={220} label={t.loading} />
    ) : aktif === "berkas" ? (
      berkasSec
    ) : aktif === "hadir" ? (
      hadir
    ) : aktif === "hasil" ? (
      hasil
    ) : aktif === "catatan" ? (
      catatan
    ) : (
      riwayat
    );

  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={c?.nama ?? d?.candidate.nama ?? "..."}
      description={c ? t.sub(c.nim, rank, total) : undefined}
      headerActions={
        i >= 0 && list.length > 1 ? (
          <div className="cwd__nav">
            <Stepper
              value={i + 1}
              min={1}
              max={list.length}
              label={t.jump}
              lessLabel={t.prev}
              moreLabel={t.next}
              fmt={(n) => t.pos(n, list.length)}
              onChange={(n) => {
                const next = list[n - 1];
                if (next) onId(next.id);
              }}
            />
          </div>
        ) : undefined
      }
      storeKey="rec-cutting-1-2"
      size="wide"
      minWidth={440}
      closeLabel={t.close}
      resizeLabel={t.resize}
      foot={
        c ? (
          <>
            <span className="hint cwd__keys">{t.keys}</span>
            <span className="grow" />
            <span
              className="n7-seg n7-seg--lg"
              role="group"
              aria-label={s2.cut.proposalFor(c.nama)}
            >
              {(["lolos", "tahan", "gagal"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  data-v={v}
                  aria-pressed={c.proposal === v}
                  disabled={!can}
                  onClick={() => onPropose(c, v)}
                >
                  {v === "lolos" ? t.proposeLolos : v === "tahan" ? t.proposeTahan : t.proposeGagal}
                </button>
              ))}
            </span>
          </>
        ) : undefined
      }
    >
      {!c ? (
        <p className="empty-note">{t.loadFail}</p>
      ) : (
        <div className="cwd">
          <div className="cwd__top">
            <div className="cwd__band" data-p={rowProposal ?? "belum"}>
              <span className="cwd__state">
                <Pill tone={rowProposal ? tone : undefined} lg>
                  {rowProposal ? s2.cut.reason[rowProposal] : t.notProposed}
                </Pill>
                {c.proposedBy && <span className="n7-by mono">{c.proposedBy}</span>}
              </span>
              <span className="cwd__chips">
                <span className="cwd__chip num">
                  {c.total !== null
                    ? t.scoreOf(c.total, skala)
                    : stage === "berkas" && c.berkas?.score != null
                      ? t.scoreOf(c.berkas.score, skala)
                      : t.whyNoScore}
                </span>
                {c.iv?.verdict && (
                  <Pill tone={{ lolos: "ok", ragu: "warn", cut: "danger" }[c.iv.verdict] as "ok"}>
                    {t.verdicts[c.iv.verdict]}
                  </Pill>
                )}
              </span>
              <ReasonTags reasons={sebab} lang={lang} max={3} />
              {rowProposal === "tahan" && !locked && <p className="cwd__held">{t.heldNote}</p>}
            </div>
            <TabLine
              label={t.tabsLabel}
              value={aktif}
              onChange={setTab}
              tabs={tabs}
              className="cwd__tabs"
            />
          </div>
          {locked && <p className="hint">{t.lockedHint}</p>}
          {panel}
        </div>
      )}
    </Drawer>
  );
}

/** Catatan Khusus of the stage as the Cutting reads it: the label, what was ticked, the notes and the conclusion. */
function CatatanRingkas({
  c,
  lang,
}: {
  c: NonNullable<NonNullable<CutDetailResponse["iv"]>["catatan"]>;
  lang: Lang;
}) {
  const k = CK[lang];
  const name = (x: { id: string; en: string }) => (lang === "id" ? x.id : x.en);
  return (
    <Sec title={k.title}>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <LabelPill label={c.label} lang={lang} />
        <span className="hint">{k.counts(c.red.length, c.plus.length)}</span>
        {c.manual && <span className="hint">{k.labelPick}</span>}
      </div>
      {c.red.length + c.plus.length === 0 && c.notes.length === 0 && !c.final ? (
        <p className="empty-note empty-note--sm">{k.none}</p>
      ) : (
        <>
          {c.red.length > 0 && (
            <ul className="cwd__concl">
              <li>
                <b>{k.red}</b>
                <span>{c.red.map(name).join(", ")}</span>
              </li>
            </ul>
          )}
          {c.plus.length > 0 && (
            <ul className="cwd__concl">
              <li>
                <b>{k.plus}</b>
                <span>{c.plus.map(name).join(", ")}</span>
              </li>
            </ul>
          )}
          {c.notes.length > 0 && (
            <ul className="cwd__concl">
              {c.notes.map((n) => (
                <li key={n.who}>
                  <b>{k.roles[n.who] ?? n.who}</b>
                  <span>{n.text}</span>
                </li>
              ))}
            </ul>
          )}
          {c.final && (
            <div className="rec-note">
              <span>
                <b>{k.final}</b> {c.final}
              </span>
            </div>
          )}
        </>
      )}
    </Sec>
  );
}
