/**
 * Tubes on the CaAs's own page (R5): the group, the topic, the submission and
 * the Presentasi turn, as four cards under one head that says what to do next.
 * A CaAs only waits and reads: Panitia build the groups and the roulette hands
 * out the topic, so the only thing sent from here is the submission. The server
 * decides every state (src/lib/recruitment/tubes.ts). Everything refetches live
 * on the `rectubes` topic, so a roulette result shows the moment its wheels stop.
 */
import { useRef, useState, type ReactNode } from "react";
import {
  ArrowSquareOutIcon,
  CheckCircleIcon,
  CircleIcon,
  FileArchiveIcon,
  FilePdfIcon,
  FilePptIcon,
  LinkIcon,
  ListChecksIcon,
  PlayIcon,
  ScrollIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import Dialog from "../../ui/Dialog";
import Pill from "../../ui/Pill";
import type { Lang } from "../../../lib/kelas";
import { isFail, recPost } from "../../../lib/recruitment/client";
import { tanggalWib } from "../../../lib/recruitment/gates";
import { bacaFileTubes, kirimFileTubes, useTubes } from "../../../lib/recruitment/tubes-client";
import type { TubesFileView, TubesMine } from "../../../lib/recruitment/tubes-api";
import type { TubesPart } from "../../../lib/recruitment/tubes";
import { Countdown, tgl } from "../shared";
import Rundown from "./Rundown";
import { TUBES } from "./tubesStrings";
import "../recruitment-tubes.css";

const wib = (iso: string) => tanggalWib(new Date(iso));
const kapan = (iso: string, lang: Lang) => {
  const w = wib(iso);
  return `${tgl(w.tanggal, lang)}, ${w.jam}`;
};
const toast = (msg: string, tone?: "danger" | "warn") => window.Toast?.show(msg, tone);

type Say = (kode: unknown) => string;

/* ------------------------------------------------------------ small pieces */

function Step({ n, label, done }: { n: number; label: string; done: boolean }) {
  return (
    <li className="tb-step" data-done={done ? "yes" : undefined}>
      <span className="tb-step__dot" aria-hidden="true">
        {done ? <CheckCircleIcon size={18} weight="fill" /> : <CircleIcon size={18} />}
      </span>
      <span className="tb-step__n num">{n}</span>
      <span>{label}</span>
    </li>
  );
}

function Section({
  icon,
  title,
  aside,
  children,
  tone,
}: {
  icon: ReactNode;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  tone?: "ok";
}) {
  return (
    <section className="panel tb-card" data-tone={tone}>
      <header className="tb-card__head">
        <span className="tb-card__ic" aria-hidden="true">
          {icon}
        </span>
        <h3 className="tb-card__t">{title}</h3>
        {aside && <span className="tb-card__aside">{aside}</span>}
      </header>
      <div className="tb-card__body">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------ the group */

function TeamCard({ lang, d }: { lang: Lang; d: TubesMine }) {
  const t = TUBES[lang].caas;
  const team = d.team;
  if (!team)
    return (
      <Section icon={<UsersThreeIcon size={22} />} title={t.step.team}>
        <div className="stack stack--sm">
          <b>{t.waitTitle}</b>
          <span className="hint">{t.waitBody}</span>
        </div>
      </Section>
    );
  return (
    <Section
      icon={<UsersThreeIcon size={22} />}
      title={team.name}
      aside={<Pill tone="ok">{t.memberCount(team.size)}</Pill>}
    >
      {team.mentor && <span className="hint">{t.mentor(team.mentor)}</span>}
      <ul className="tb-members">
        {team.members.map((m) => (
          <li className="tb-member" key={m.candidateId}>
            <span className="tb-member__av" aria-hidden="true">
              {m.nama.slice(0, 1)}
            </span>
            <span className="stack" style={{ gap: 0, minWidth: 0 }}>
              <b>
                {m.nama}
                {m.me ? ` (${t.you})` : ""}
              </b>
              <span className="hint num">
                {m.nim} · {m.kelas}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ------------------------------------------------------------ the topic */

function TopicCard({ lang, d }: { lang: Lang; d: TubesMine }) {
  const t = TUBES[lang].caas;
  const team = d.team;
  const tt = team?.topic ?? null;
  return (
    <Section icon={<FilePdfIcon size={22} />} title={t.step.topic} tone={tt ? "ok" : undefined}>
      {tt ? (
        <div className="stack stack--sm">
          <h4 className="tb-topic">{tt.title}</h4>
          <span className="eyebrow">{t.topicBrief}</span>
          <p className="tb-brief">{tt.brief}</p>
        </div>
      ) : !team ? (
        <p className="hint">
          {d.times.techmeetAt ? t.topicSoon(kapan(d.times.techmeetAt, lang)) : t.topicNone}
        </p>
      ) : (
        <p className="hint">{t.topicWait}</p>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------ the submission */

const PART_ICON: Record<string, ReactNode> = {
  code: <FileArchiveIcon size={20} />,
  ppt: <FilePptIcon size={20} />,
  demo: <PlayIcon size={20} />,
};

function SendDialog({
  lang,
  part,
  have,
  say,
  onClose,
  onDone,
}: {
  lang: Lang;
  part: TubesPart;
  have: TubesFileView | undefined;
  say: Say;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = TUBES[lang].caas;
  const [mode, setMode] = useState<"file" | "link">(
    part.link && have?.kind === "link" ? "link" : "file",
  );
  const [link, setLink] = useState(have?.kind === "link" ? (have.url ?? "") : "");
  const [pct, setPct] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const sendFile = async (f: File) => {
    setErr(null);
    setPct(0);
    const r = await kirimFileTubes(part, f, setPct);
    setPct(null);
    if (!r.ok) return setErr(say(r.kode));
    toast(t.sentOk);
    onDone();
    onClose();
  };
  const saveLink = async () => {
    setErr(null);
    const r = await recPost<{ ok: true }>("tubes-file-save", { part: part.key, link });
    if (isFail(r)) return setErr(say(r.kode));
    toast(t.sentOk);
    onDone();
    onClose();
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && pct === null && onClose()}
      title={part.label[lang === "en" ? "en" : "id"]}
      description={t.limit(part.ext.join(", "), part.mb)}
      lang={lang}
      size="md"
      actions={
        <button type="button" className="btn btn--ghost" disabled={pct !== null} onClick={onClose}>
          <span className="btn__label">{t.close}</span>
        </button>
      }
    >
      <div className="stack">
        {part.link && (
          <div
            className="tb-seg"
            role="radiogroup"
            aria-label={part.label[lang === "en" ? "en" : "id"]}
          >
            {(["file", "link"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                className="tb-seg__b"
                onClick={() => setMode(m)}
              >
                {m === "file" ? t.asFile : t.asLink}
              </button>
            ))}
          </div>
        )}
        {mode === "file" ? (
          <div className="stack stack--sm">
            <input
              ref={fileRef}
              type="file"
              aria-label={part.label[lang === "en" ? "en" : "id"]}
              className="tb-file"
              accept={part.ext.join(",")}
              disabled={pct !== null}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void sendFile(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="btn btn--primary"
              disabled={pct !== null}
              onClick={() => fileRef.current?.click()}
            >
              <span className="btn__label">{pct === null ? t.pickFile : t.uploading(pct)}</span>
            </button>
            {pct !== null && (
              <div className="tb-bar" aria-hidden="true">
                <i style={{ transform: `translateX(${pct - 100}%)` }} />
              </div>
            )}
          </div>
        ) : (
          <label className="field">
            <span className="field__label">{t.linkLabel}</span>
            <input
              className="field__input"
              value={link}
              placeholder="https://"
              onChange={(e) => setLink(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void saveLink()}
            />
            <span className="hint">{t.linkHint}</span>
            <div>
              <button type="button" className="btn btn--primary" onClick={() => void saveLink()}>
                <span className="btn__label">{t.linkSave}</span>
              </button>
            </div>
          </label>
        )}
        {err && (
          <p className="rec-note" data-t="danger" role="alert">
            <span>{err}</span>
          </p>
        )}
      </div>
    </Dialog>
  );
}

function SubmitCard({
  lang,
  d,
  say,
  refresh,
}: {
  lang: Lang;
  d: TubesMine;
  say: Say;
  refresh: () => void;
}) {
  const t = TUBES[lang].caas;
  const team = d.team;
  const [send, setSend] = useState<TubesPart | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const state = d.times.submit;
  const can = !!team && (state === "buka" || state === "izin");

  const open = async (part: string) => {
    if (!team) return;
    setBusy(part);
    const r = await bacaFileTubes(team.id, part);
    setBusy(null);
    if (isFail(r)) return toast(say(r.kode), "danger");
    window.open(r.url, "_blank", "noopener,noreferrer");
  };
  const remove = async (part: string) => {
    const r = await recPost<{ ok: true }>("tubes-file-delete", { part });
    if (isFail(r)) toast(say(r.kode), "danger");
    else toast(t.removedOk);
    refresh();
  };

  const status = team?.status ?? "none";
  return (
    <Section
      icon={<FileArchiveIcon size={22} />}
      title={t.submitTitle}
      tone={status === "complete" || status === "over" ? "ok" : undefined}
      aside={
        team ? (
          <Pill
            tone={
              status === "complete"
                ? "ok"
                : status === "late"
                  ? "danger"
                  : status === "over"
                    ? "warn"
                    : undefined
            }
          >
            {t.status[status]}
          </Pill>
        ) : undefined
      }
    >
      {!team ? (
        <p className="hint">{t.waitTitle}</p>
      ) : (
        <div className="stack">
          <span className="hint">{t.submitBody}</span>
          {state === "belum" && d.times.openAt && (
            <p className="hint">{t.submitNotYet(kapan(d.times.openAt, lang))}</p>
          )}
          {d.times.closeAt && state !== "belum" && state !== "tutup" && (
            <div className="row tb-close" style={{ gap: 10, flexWrap: "wrap" }}>
              <span className="hint">{t.closesIn}</span>
              <Countdown ke={new Date(d.times.closeAt).getTime()} label={t.closesIn} lang={lang} />
            </div>
          )}
          {state === "tutup" && (
            <p className="rec-note" data-t="danger">
              <span>{t.closedLate}</span>
            </p>
          )}
          {team.override && (
            <p className="rec-note" data-t="warn">
              <b>{t.overridden(team.override.until ? kapan(team.override.until, lang) : "")}</b>
              <span>
                {t.overrideNote}: {team.override.note}
              </span>
            </p>
          )}
          <ul className="tb-parts">
            {d.setting.parts.map((p) => {
              const f = team.files.find((x) => x.part === p.key);
              return (
                <li className="tb-part" key={p.key} data-have={f ? "yes" : undefined}>
                  <span className="tb-part__ic" aria-hidden="true">
                    {f?.kind === "link" ? (
                      <LinkIcon size={20} />
                    ) : (
                      (PART_ICON[p.key] ?? <FileArchiveIcon size={20} />)
                    )}
                  </span>
                  <span className="stack" style={{ gap: 0, minWidth: 0 }}>
                    <b>{p.label[lang === "en" ? "en" : "id"]}</b>
                    <span className="hint">
                      {f
                        ? `${f.kind === "link" ? f.url : f.name}${f.kind === "file" ? ` · ${(f.size / 1048576).toFixed(1)} MB` : ""}`
                        : `${p.required ? t.partNeeded : t.partOptional} · ${t.limit(p.ext.join(", "), p.mb)}`}
                    </span>
                    {f && <span className="hint">{t.by(f.by)}</span>}
                  </span>
                  <span className="tb-part__s">
                    {f && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={busy === p.key}
                        onClick={() => void open(p.key)}
                      >
                        <ArrowSquareOutIcon size={14} aria-hidden="true" />
                        <span className="btn__label">{t.open}</span>
                      </button>
                    )}
                    {can && (
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => setSend(p)}
                      >
                        <span className="btn__label">{f ? t.replace : t.sendFile}</span>
                      </button>
                    )}
                    {can && f && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => void remove(p.key)}
                      >
                        <span className="btn__label">{t.remove}</span>
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {send && team && (
        <SendDialog
          lang={lang}
          part={send}
          have={team.files.find((x) => x.part === send.key)}
          say={say}
          onClose={() => setSend(null)}
          onDone={refresh}
        />
      )}
    </Section>
  );
}

/* ------------------------------------------------------------ the Presentasi turn */

function TurnCard({ lang, d }: { lang: Lang; d: TubesMine }) {
  const t = TUBES[lang].caas;
  const turn = d.team?.turn ?? null;
  return (
    <Section icon={<PlayIcon size={22} />} title={t.turnTitle} tone={turn ? "ok" : undefined}>
      {turn ? (
        <div className="stack stack--sm">
          <div className="tb-big">
            <b>{turn.table}</b>
            <span className="num">{t.turnBody(turn.place, wib(turn.startsAt).jam)}</span>
          </div>
          <span className="hint">
            {d.times.presentasiAt ? tgl(wib(d.times.presentasiAt).tanggal, lang) : ""}
          </span>
        </div>
      ) : (
        <p className="empty-note">{t.turnNone}</p>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------ the rules and the Techmeet */

function RulesCard({ lang }: { lang: Lang }) {
  const r = TUBES[lang].caas.rules;
  return (
    <Section icon={<ScrollIcon size={22} />} title={r.title}>
      <div className="stack stack--sm">
        <b>{r.iotTitle}</b>
        <ul className="tb-rules">
          {r.iot.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <b>{r.slidesTitle}</b>
        <ul className="tb-rules">
          {r.slides.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <span className="hint">{r.format}</span>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------ the whole */

export default function TubesCard({ lang, enabled }: { lang: Lang; enabled: boolean }) {
  const q = useTubes(enabled);
  const w = TUBES[lang];
  const t = w.caas;
  const d = q.data;
  const say: Say = (k) => (w.err as Record<string, string>)[String(k)] ?? w.err.lain ?? "";
  if (!enabled || !d || !d.eligible) return null;

  const team = d.team;
  const done = {
    team: !!team,
    topic: !!team?.topic,
    submit: team?.status === "complete" || team?.status === "over",
    turn: !!team?.turn,
  };
  const next = !done.team
    ? t.next.team
    : !done.topic
      ? t.next.topic
      : !done.submit
        ? t.next.submit
        : !done.turn
          ? t.next.turn
          : t.next.done;

  return (
    <div className="tb" aria-label={t.title}>
      <section className="panel tb-head">
        <div className="stack stack--sm" style={{ minWidth: 0 }}>
          <span className="eyebrow">{t.title}</span>
          <h2 className="h3" style={{ margin: 0 }}>
            {next}
          </h2>
          <span className="hint">{t.lede}</span>
        </div>
        <ol className="tb-steps">
          <Step n={1} label={t.step.team} done={done.team} />
          <Step n={2} label={t.step.topic} done={done.topic} />
          <Step n={3} label={t.step.submit} done={done.submit} />
          <Step n={4} label={t.step.turn} done={done.turn} />
        </ol>
      </section>
      {/* Two columns of stacked cards, so a tall card never leaves a hole beside it. On a phone they read Grup, Topik, Presentasi. */}
      <div className="tb-grid">
        <div className="tb-col" data-col="a">
          <TeamCard lang={lang} d={d} />
          <TopicCard lang={lang} d={d} />
          {d.times.techmeetAt && (
            <Section icon={<ListChecksIcon size={22} />} title={w.run.title}>
              <Rundown lang={lang} start={d.times.techmeetAt} />
            </Section>
          )}
        </div>
        <div className="tb-col" data-col="b">
          <TurnCard lang={lang} d={d} />
          <RulesCard lang={lang} />
        </div>
        <div className="tb-wide">
          <SubmitCard lang={lang} d={d} say={say} refresh={q.refresh} />
        </div>
      </div>
    </div>
  );
}
