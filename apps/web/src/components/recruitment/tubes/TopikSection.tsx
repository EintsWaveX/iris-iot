/**
 * Tubes, Topik dan Brief: the topics and who holds each, the group size range,
 * and the roulette screen. Topics are never chosen: at the Techmeet one wheel
 * picks a group and a second wheel picks its topic, and the members see the
 * result the moment the wheels stop. Akademik edits; any Panitia reads.
 */
import { useState } from "react";
import {
  DiceFiveIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import Dialog from "../../ui/Dialog";
import { Stepper } from "../../ui/Controls";
import IconButton from "../../ui/IconButton";
import Pill from "../../ui/Pill";
import { isFail, recPost } from "../../../lib/recruitment/client";
import { useLatihanMode } from "../../../lib/recruitment/latihan-client";
import type { TubesBoardTopic } from "../../../lib/recruitment/tubes-api";
import Rundown from "./Rundown";
import { STEP, toast, type PanelCtx } from "./panelShared";
import Wheel from "./Wheel";

/* ------------------------------------------------------------ the topic form */

function TopicDialog({
  c,
  topic,
  onClose,
}: {
  c: PanelCtx;
  topic: TubesBoardTopic | null;
  onClose: () => void;
}) {
  const { w } = c;
  const [title, setTitle] = useState(topic?.title ?? "");
  const [brief, setBrief] = useState(topic?.brief ?? "");
  const [cap, setCap] = useState(String(topic?.cap ?? 3));
  const [miss, setMiss] = useState<string | null>(null);
  const go = async () => {
    if (!title.trim()) return setMiss("title");
    if (!brief.trim()) return setMiss("brief");
    const n = Number(cap);
    if (!Number.isInteger(n) || n < 1 || n > 40) return setMiss("cap");
    const ok = await c.post(
      "tubes-topic-save",
      { id: topic?.id, title, brief, cap: n },
      w.topicSave,
    );
    if (ok) onClose();
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={topic ? w.editTopic : w.addTopic}
      lang={c.lang}
      actions={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            <span className="btn__label">{w.cancel}</span>
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={c.busy}
            onClick={() => void go()}
          >
            <span className="btn__label">{w.topicSave}</span>
          </button>
        </>
      }
    >
      <div className="stack">
        <label className="field">
          <span className="field__label">{w.topicTitle}</span>
          <input
            className="field__input"
            value={title}
            maxLength={80}
            aria-invalid={miss === "title" ? true : undefined}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="field">
          <span className="field__label">{w.topicBrief}</span>
          <textarea
            className="field__input"
            rows={7}
            value={brief}
            maxLength={2000}
            aria-invalid={miss === "brief" ? true : undefined}
            onChange={(e) => setBrief(e.target.value)}
          />
        </label>
        <label className="field">
          <span className="field__label">{w.topicCap}</span>
          <input
            className="field__input"
            type="number"
            min={1}
            max={40}
            value={cap}
            aria-invalid={miss === "cap" ? true : undefined}
            onChange={(e) => setCap(e.target.value)}
            style={{ maxWidth: 120 }}
          />
        </label>
        {miss && (
          <p className="hint tb-warn" role="alert">
            {c.say("data_salah")}
          </p>
        )}
      </div>
    </Dialog>
  );
}

/* ------------------------------------------------------------ who holds it */

function WhoDialog({
  c,
  topic,
  onClose,
}: {
  c: PanelCtx;
  topic: TubesBoardTopic;
  onClose: () => void;
}) {
  const { w, b } = c;
  const can = b.rights.topics;
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={topic.title}
      description={w.topicTeams(topic.used, topic.cap)}
      lang={c.lang}
      actions={
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          <span className="btn__label">{w.close}</span>
        </button>
      }
    >
      {b.teams.length === 0 ? (
        <p className="empty-note">{w.noTeamYet}</p>
      ) : (
        <div className="tp-list" role="radiogroup" aria-label={topic.title}>
          {b.teams.map((t) => {
            const mine = t.topicId === topic.id;
            const other = b.topics.find((x) => x.id === t.topicId);
            return (
              <button
                key={t.id}
                type="button"
                className="tp-pick"
                role="radio"
                aria-checked={mine}
                disabled={!can || c.busy}
                onClick={() =>
                  void c.post("tubes-topic-set", { teamId: t.id, topicId: mine ? null : topic.id })
                }
              >
                <span className="stack" style={{ gap: 0 }}>
                  <b>{t.name}</b>
                  <span className="hint">
                    {mine ? w.topicSet : other ? `${w.topicSet}: ${other.title}` : w.topicNone}
                  </span>
                </span>
                <span className="hint num">{w.size(t.size)}</span>
              </button>
            );
          })}
        </div>
      )}
    </Dialog>
  );
}

/* ------------------------------------------------------------ the draw screen */

type Pick = { teamId: number; topicId: number };

function DrawDialog({ c, onClose }: { c: PanelCtx; onClose: () => void }) {
  const { w, b } = c;
  const [busy, setBusy] = useState(false);
  // The groups on the first wheel, kept as they were when the spin began so a live refresh never moves a slice.
  const [pool, setPool] = useState<{ id: number; name: string }[]>([]);
  const [pick, setPick] = useState<Pick | null>(null);
  const [runs, setRuns] = useState({ team: 0, topic: 0 });
  const [stage, setStage] = useState<"idle" | "team" | "topic" | "done">("idle");
  const waiting = b.teams.filter((t) => !t.drawn && t.size > 0);
  const drawn = b.teams.filter((t) => t.drawn).length;
  const shown = stage === "idle" ? waiting.map((t) => ({ id: t.id, name: t.name })) : pool;
  const teamAt = pick ? shown.findIndex((x) => x.id === pick.teamId) : -1;
  const topicAt = pick ? b.topics.findIndex((x) => x.id === pick.topicId) : -1;
  const topicOf = pick ? b.topics.find((x) => x.id === pick.topicId) : null;

  const spin = async () => {
    if (busy || waiting.length === 0) return;
    setBusy(true);
    const r = await recPost<{ ok: true; pick: Pick | null }>("tubes-roulette", {});
    if (isFail(r) || !r.pick) {
      setBusy(false);
      return toast(c.say(isFail(r) ? r.kode : "tidak_ada"), "danger");
    }
    setPool(waiting.map((t) => ({ id: t.id, name: t.name })));
    setPick(r.pick);
    setStage("team");
    setRuns((x) => ({ ...x, team: x.team + 1 }));
  };
  const teamLanded = () => {
    setStage("topic");
    setRuns((x) => ({ ...x, topic: x.topic + 1 }));
  };
  // Only now does the topic go to the members' accounts.
  const topicLanded = async () => {
    if (!pick) return;
    const ok = await c.post("tubes-roulette-reveal", { teamId: pick.teamId });
    setStage(ok ? "done" : "idle");
    setBusy(false);
  };
  const reset = async () => {
    await c.post("tubes-draw-reset", {});
    setPick(null);
    setStage("idle");
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title={w.drawTitle}
      description={w.drawLede}
      lang={c.lang}
      size="xl"
      actions={
        <>
          <button
            type="button"
            className="btn btn--ghost"
            disabled={busy}
            onClick={() => void reset()}
          >
            <span className="btn__label">{w.drawRestart}</span>
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            disabled={busy || waiting.length === 0}
            onClick={() => void c.post("tubes-draw", {})}
          >
            <span className="btn__label">{w.drawAll}</span>
          </button>
          <span className="grow" />
          <button type="button" className="btn btn--ghost" disabled={busy} onClick={onClose}>
            <span className="btn__label">{w.close}</span>
          </button>
        </>
      }
    >
      <div className="tp-draw">
        <div className="stack stack--sm" style={{ textAlign: "center" }}>
          <span className="eyebrow">
            {stage === "team" || stage === "topic"
              ? w.drawNow
              : waiting.length > 0
                ? w.drawNext
                : w.drawDone}
          </span>
          <span className="hint num">{w.drawn(drawn, b.teams.length)}</span>
        </div>
        <div className="tp-wheels">
          <Wheel
            title={w.drawGroup}
            items={shown.map((x) => x.name)}
            target={teamAt >= 0 ? teamAt : null}
            runKey={runs.team}
            active={stage !== "topic" && stage !== "done"}
            onDone={teamLanded}
          />
          <Wheel
            title={w.drawTopicLabel}
            items={b.topics.map((x) => x.title)}
            target={stage === "topic" || stage === "done" ? topicAt : null}
            runKey={runs.topic}
            active={stage === "topic" || stage === "done"}
            onDone={() => void topicLanded()}
          />
        </div>
        <div className="row" style={{ justifyContent: "center" }}>
          <button
            type="button"
            className="btn btn--primary btn--lg"
            disabled={waiting.length === 0 || busy || b.topics.length === 0}
            onClick={() => void spin()}
          >
            <DiceFiveIcon size={20} aria-hidden="true" />
            <span className="btn__label">{busy ? w.spinning : w.spin}</span>
          </button>
        </div>
        {stage === "done" && topicOf && (
          <div className="rec-note" role="status">
            <b>{topicOf.title}</b>
            <span>{topicOf.brief}</span>
          </div>
        )}
      </div>
    </Dialog>
  );
}

/* ------------------------------------------------------------ the section */

export default function TopikSection({ c }: { c: PanelCtx }) {
  const { w, b, lang } = c;
  const can = b.rights.topics;
  const latihan = useLatihanMode() !== null;
  const [edit, setEdit] = useState<TubesBoardTopic | "new" | null>(null);
  const [who, setWho] = useState<number | null>(null);
  const [draw, setDraw] = useState(false);
  const [del, setDel] = useState<TubesBoardTopic | null>(null);
  const drawn = b.teams.filter((t) => t.drawn).length;

  const step = { less: STEP[lang].less, more: STEP[lang].more };
  const setting = (patch: Partial<typeof b.setting>) =>
    c.post("setting-save", { key: "tim", value: { ...b.setting, ...patch } });

  return (
    <div className="stack">
      {b.times.techmeetAt && (
        <details className="panel">
          <summary className="h4">{c.all.run.title}</summary>
          <Rundown lang={lang} start={b.times.techmeetAt} />
        </details>
      )}
      <section className="panel tp-ctl">
        <div className="tp-ctl__g">
          <div className="stack stack--sm">
            <span className="hint">{w.teamSize}</span>
            <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
              <Stepper
                value={b.setting.teamMin}
                min={2}
                max={b.setting.teamMax}
                label={`${w.teamSize}: ${w.teamMin}`}
                fmt={(v) => `${w.teamMin} ${v}`}
                lessLabel={step.less}
                moreLabel={step.more}
                disabled={!b.rights.config || c.busy}
                onChange={(n) => void setting({ teamMin: n })}
              />
              <Stepper
                value={b.setting.teamMax}
                min={b.setting.teamMin}
                max={8}
                label={`${w.teamSize}: ${w.teamMax}`}
                fmt={(v) => `${w.teamMax} ${v}`}
                lessLabel={step.less}
                moreLabel={step.more}
                disabled={!b.rights.config || c.busy}
                onChange={(n) => void setting({ teamMax: n })}
              />
            </div>
          </div>
        </div>
        <div className="tp-ctl__p">
          <div className="stack" style={{ gap: 4, minWidth: 0 }}>
            <div className="row" style={{ gap: 8 }}>
              <b>{w.drawTitle}</b>
              <Pill tone={drawn > 0 && drawn === b.teams.length ? "ok" : "warn"}>
                {drawn}/{b.teams.length}
              </Pill>
            </div>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!can || b.topics.length === 0 || b.teams.length === 0}
            onClick={() => setDraw(true)}
          >
            <DiceFiveIcon size={18} aria-hidden="true" />
            <span className="btn__label">{w.drawScreen}</span>
          </button>
        </div>
        {!can && <span className="hint">{w.topicsHint}</span>}
      </section>

      <div className="tp-bar">
        <span className="hint">{latihan && b.topics.length > 0 ? w.topicExample : ""}</span>
        <span className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn btn--inverse btn--sm"
            disabled={!can}
            onClick={() => setEdit("new")}
          >
            <PlusIcon size={16} aria-hidden="true" />
            <span className="btn__label">{w.addTopic}</span>
          </button>
        </span>
      </div>

      {b.topics.length === 0 ? (
        <p className="empty-note">{w.noTopics}</p>
      ) : (
        <div className="tp-grid">
          {b.topics.map((t) => (
            <section
              key={t.id}
              className="panel tp-top"
              data-over={t.used > t.cap ? "yes" : undefined}
            >
              <div className="row row--between" style={{ gap: 8, alignItems: "flex-start" }}>
                <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                  <h2 className="h4" style={{ margin: 0, overflowWrap: "anywhere" }}>
                    {t.title}
                  </h2>
                  <span className="row" style={{ gap: 6 }}>
                    {latihan && <Pill>{w.topicExampleTag}</Pill>}
                    <span className="hint num">{w.topicTeams(t.used, t.cap)}</span>
                  </span>
                </div>
                <span className="row" style={{ gap: 4 }}>
                  <IconButton
                    sm
                    icon={PencilSimpleIcon}
                    label={w.editTopic}
                    disabled={!can}
                    onClick={() => setEdit(t)}
                  />
                  <IconButton
                    sm
                    kind="danger"
                    icon={TrashIcon}
                    label={w.topicDelete}
                    disabled={!can}
                    onClick={() => setDel(t)}
                  />
                </span>
              </div>
              <p className="tp-top__b">{t.brief}</p>
              <div
                className="tp-bar2"
                role="progressbar"
                aria-label={t.title}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, Math.round((t.used / t.cap) * 100))}
              >
                <i style={{ width: `${Math.min(100, Math.round((t.used / t.cap) * 100))}%` }} />
              </div>
              <div>
                <button
                  type="button"
                  className="btn btn--inverse btn--sm"
                  onClick={() => setWho(t.id)}
                >
                  <UsersThreeIcon size={16} aria-hidden="true" />
                  <span className="btn__label">{w.topicWho}</span>
                </button>
              </div>
            </section>
          ))}
        </div>
      )}

      {edit && (
        <TopicDialog c={c} topic={edit === "new" ? null : edit} onClose={() => setEdit(null)} />
      )}
      {who !== null && b.topics.find((x) => x.id === who) && (
        <WhoDialog c={c} topic={b.topics.find((x) => x.id === who)!} onClose={() => setWho(null)} />
      )}
      {draw && <DrawDialog c={c} onClose={() => setDraw(false)} />}
      {del && (
        <Dialog
          open
          onOpenChange={(o) => !o && setDel(null)}
          title={del.title}
          description={w.topicDelete}
          lang={lang}
          size="sm"
          blocking
          actions={
            <>
              <button type="button" className="btn btn--ghost" onClick={() => setDel(null)}>
                <span className="btn__label">{w.cancel}</span>
              </button>
              <button
                type="button"
                className="btn btn--danger"
                onClick={() =>
                  void c.post("tubes-topic-delete", { id: del.id }).then(() => setDel(null))
                }
              >
                <span className="btn__label">{w.topicDelete}</span>
              </button>
            </>
          }
        />
      )}
    </div>
  );
}
