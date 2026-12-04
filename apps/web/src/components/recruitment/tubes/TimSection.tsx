/**
 * Tubes, Grup: every group and who is in it, the CaAs still without a group,
 * each group's own size, and the lock that lets every CaAs see their group.
 * Panitia with the Plotting right build the groups (a CaAs never makes or joins
 * one); until the lock a CaAs only sees "waiting". Everything is live on the
 * `rectubes` topic.
 */
import { NOUN, Paged } from "../../ui/Pager";
import { useState } from "react";
import {
  CrownSimpleIcon,
  PencilSimpleIcon,
  TrashIcon,
  UserCircleIcon,
  UserMinusIcon,
  UserPlusIcon,
} from "@phosphor-icons/react";
import Dialog from "../../ui/Dialog";
import { Stepper } from "../../ui/Controls";
import IconButton from "../../ui/IconButton";
import type { TubesBoardCandidate, TubesBoardTeam } from "../../../lib/recruitment/tubes-api";
import { STEP, type PanelCtx } from "./panelShared";

/* ------------------------------------------------------------ small dialogs */

function Ask({
  c,
  title,
  body,
  go,
  danger,
  run,
  onClose,
}: {
  c: PanelCtx;
  title: string;
  body: string;
  go: string;
  danger?: boolean;
  run: () => Promise<unknown>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      description={body}
      lang={c.lang}
      size="sm"
      blocking
      actions={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            <span className="btn__label">{c.w.cancel}</span>
          </button>
          <button
            type="button"
            className={`btn btn--${danger ? "danger" : "primary"}`}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await run();
              setBusy(false);
              onClose();
            }}
          >
            <span className="btn__label">{go}</span>
          </button>
        </>
      }
    />
  );
}

/** One short text of a group: its name, or its mentor. */
function NameDialog({
  c,
  team,
  field,
  onClose,
}: {
  c: PanelCtx;
  team: TubesBoardTeam;
  field: "name" | "mentor";
  onClose: () => void;
}) {
  const [v, setV] = useState(team[field]);
  const title = field === "name" ? c.w.renameTeam : c.w.mentorSet;
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      lang={c.lang}
      size="sm"
      actions={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            <span className="btn__label">{c.w.cancel}</span>
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() =>
              void c
                .post("tubes-team-admin", {
                  op: field === "name" ? "rename" : "mentor",
                  teamId: team.id,
                  [field]: v,
                })
                .then((ok) => ok && onClose())
            }
          >
            <span className="btn__label">{c.w.save}</span>
          </button>
        </>
      }
    >
      <input
        className="field__input"
        aria-label={title}
        value={v}
        maxLength={field === "name" ? 40 : 24}
        onChange={(e) => setV(e.target.value)}
      />
    </Dialog>
  );
}

/** Pick a CaAs without a team to put into `team`. */
function AddMember({
  c,
  team,
  onClose,
}: {
  c: PanelCtx;
  team: TubesBoardTeam;
  onClose: () => void;
}) {
  const free = c.b.candidates.filter((x) => x.teamId === null);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${c.w.addMember} · ${team.name}`}
      lang={c.lang}
      actions={
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          <span className="btn__label">{c.w.close}</span>
        </button>
      }
    >
      {free.length === 0 ? (
        <p className="hint">{c.w.unteamed(0)}</p>
      ) : (
        <div className="tp-list">
          {free.map((x) => (
            <button
              key={x.id}
              type="button"
              className="tp-pick"
              disabled={c.busy}
              onClick={() =>
                void c
                  .post("tubes-team-admin", { op: "add", teamId: team.id, candidateId: x.id })
                  .then((ok) => ok && onClose())
              }
            >
              <span className="stack" style={{ gap: 0 }}>
                <b>{x.nama}</b>
                <span className="hint num">
                  {x.nim} · {x.kelas}
                </span>
              </span>
              <UserPlusIcon size={18} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </Dialog>
  );
}

/* ------------------------------------------------------------ one team */

function TeamCard({
  c,
  t,
  onName,
  onMentor,
  onAdd,
  onDisband,
}: {
  c: PanelCtx;
  t: TubesBoardTeam;
  onName: () => void;
  onMentor: () => void;
  onAdd: () => void;
  onDisband: () => void;
}) {
  const { w, b, lang } = c;
  const can = b.rights.teams;
  const topic = b.topics.find((x) => x.id === t.topicId);
  const step = { less: STEP[lang].less, more: STEP[lang].more };
  const setSize = (size: number | null) =>
    c.post("tubes-team-admin", { op: "size", teamId: t.id, size });
  return (
    <section className="panel tp-team">
      <div className="row row--between" style={{ gap: 8, alignItems: "flex-start" }}>
        <div className="stack" style={{ gap: 2, minWidth: 0 }}>
          <h2 className="h4" style={{ margin: 0, overflowWrap: "anywhere" }}>
            {t.name}
          </h2>
          <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            <span className="tp-chip" data-t={t.problem ? "warn" : "ok"}>
              {w.size(t.size)}
              {t.problem ? ` · ${t.problem === "kurang" ? w.tooFew : w.tooMany}` : ""}
            </span>
            <span className="tp-chip">{t.mentor || w.mentorNone}</span>
            {t.table && (
              <span className="tp-chip">
                {b.tables.find((x) => x.slotId === t.table!.slotId)?.room}
              </span>
            )}
          </span>
        </div>
        {can && (
          <span className="row" style={{ gap: 2 }}>
            <IconButton sm icon={PencilSimpleIcon} label={w.renameTeam} onClick={onName} />
            <IconButton sm icon={UserCircleIcon} label={w.mentorSet} onClick={onMentor} />
            <IconButton sm icon={UserPlusIcon} label={w.addMember} onClick={onAdd} />
            <IconButton sm kind="danger" icon={TrashIcon} label={w.disband} onClick={onDisband} />
          </span>
        )}
      </div>
      <ul className="tp-team__m">
        {t.members.map((m) => (
          <li key={m.candidateId}>
            <span className="tp-team__who">
              <b>
                {m.leader && <CrownSimpleIcon size={14} weight="fill" aria-hidden="true" />}
                {m.nama}
              </b>
              <span className="hint num">{m.nim}</span>
            </span>
            <span className="tp-team__a">
              {can && !m.leader && (
                <IconButton
                  sm
                  icon={CrownSimpleIcon}
                  label={w.makeLeader}
                  disabled={c.busy}
                  onClick={() =>
                    void c.post("tubes-team-admin", {
                      op: "leader",
                      teamId: t.id,
                      candidateId: m.candidateId,
                    })
                  }
                />
              )}
              {can && !m.leader && (
                <IconButton
                  sm
                  icon={UserMinusIcon}
                  label={w.removeMember}
                  disabled={c.busy}
                  onClick={() =>
                    void c.post("tubes-team-admin", {
                      op: "remove",
                      teamId: t.id,
                      candidateId: m.candidateId,
                    })
                  }
                />
              )}
            </span>
          </li>
        ))}
      </ul>
      <div className="stack stack--sm">
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <Stepper
            value={t.target ?? t.size}
            min={1}
            max={8}
            label={w.groupSize}
            fmt={(v) => `${w.groupSize}: ${v}`}
            lessLabel={step.less}
            moreLabel={step.more}
            disabled={!can || c.busy}
            onChange={(n) => void setSize(n)}
          />
          {t.target !== null && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={!can || c.busy}
              onClick={() => void setSize(null)}
            >
              <span className="btn__label">{w.groupSizeAuto}</span>
            </button>
          )}
        </div>
        <span className="hint">
          {w.topicSet}: {topic ? topic.title : w.topicNone}
        </span>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ the section */

export default function TimSection({ c }: { c: PanelCtx }) {
  const { w, b } = c;
  const can = b.rights.teams;
  const [name, setName] = useState<{ team: TubesBoardTeam; field: "name" | "mentor" } | null>(null);
  const [add, setAdd] = useState<TubesBoardTeam | null>(null);
  const [off, setOff] = useState<TubesBoardTeam | null>(null);
  const [auto, setAuto] = useState(false);
  const [lockAsk, setLockAsk] = useState(false);
  const free: TubesBoardCandidate[] = b.candidates.filter((x) => x.teamId === null);
  const lockNow = b.times.locked;
  const inTeam = b.teams.reduce((n, x) => n + x.members.length, 0);

  return (
    <div className="stack">
      <section className="panel tp-ctl">
        <dl className="tp-sum">
          {(
            [
              [w.teams, String(b.teams.length)],
              [w.sumIn, String(inTeam)],
              [w.sumFree, String(free.length)],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="tp-sum__i">
              <dt className="hint">{k}</dt>
              <dd className="tp-sum__v">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="tp-ctl__g">
          <div className="stack stack--sm">
            <b>{lockNow ? w.lockedNow : w.open}</b>
            <span className="hint">{w.lockInfo}</span>
          </div>
          <span className="tp-ctl__act">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={!can || free.length === 0}
              onClick={() => setAuto(true)}
            >
              <span className="btn__label">{w.makeTeams}</span>
            </button>
            {lockNow ? (
              <button
                type="button"
                className="btn btn--inverse btn--sm"
                disabled={!can || c.busy}
                onClick={() => void c.post("tubes-team-lock", { mode: "open" })}
              >
                <span className="btn__label">{w.unlockTeams}</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--primary btn--sm"
                disabled={!can || c.busy || b.teams.length === 0}
                onClick={() => setLockAsk(true)}
              >
                <span className="btn__label">{w.lockTeams}</span>
              </button>
            )}
          </span>
        </div>
      </section>

      {b.teams.length === 0 ? (
        <p className="empty-note">{w.noTeamYet}</p>
      ) : (
        <Paged items={b.teams} id="tubes-tim" size={10} noun={NOUN[c.lang].tim} lang={c.lang}>
          {(rowsP) => (
            <div className="tp-grid">
              {rowsP.map((t) => (
                <TeamCard
                  key={t.id}
                  c={c}
                  t={t}
                  onName={() => setName({ team: t, field: "name" })}
                  onMentor={() => setName({ team: t, field: "mentor" })}
                  onAdd={() => setAdd(t)}
                  onDisband={() => setOff(t)}
                />
              ))}
            </div>
          )}
        </Paged>
      )}

      {free.length > 0 && (
        <section className="panel stack">
          <div className="row row--between">
            <b>{w.unteamed(free.length)}</b>
          </div>
          <div className="tp-list">
            {free.map((x) => (
              <div key={x.id} className="tp-pick" role="group">
                <span className="stack" style={{ gap: 0 }}>
                  <b>{x.nama}</b>
                  <span className="hint num">
                    {x.nim} · {x.kelas}
                  </span>
                </span>
                {can && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    disabled={c.busy}
                    onClick={() =>
                      void c.post("tubes-team-admin", { op: "make", candidateId: x.id })
                    }
                  >
                    <span className="btn__label">{w.newTeam}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {name && (
        <NameDialog c={c} team={name.team} field={name.field} onClose={() => setName(null)} />
      )}
      {add && <AddMember c={c} team={add} onClose={() => setAdd(null)} />}
      {off && (
        <Ask
          c={c}
          title={`${w.disband} · ${off.name}`}
          body={w.disbandAsk}
          go={w.disband}
          danger
          run={() => c.post("tubes-team-admin", { op: "disband", teamId: off.id })}
          onClose={() => setOff(null)}
        />
      )}
      {auto && (
        <Ask
          c={c}
          title={w.makeTeams}
          body={w.makeTeamsBody(free.length, b.setting.teamMin, b.setting.teamMax)}
          go={w.makeTeams}
          run={() => c.post("tubes-team-auto", {})}
          onClose={() => setAuto(false)}
        />
      )}
      {lockAsk && (
        <Ask
          c={c}
          title={w.lockTeams}
          body={w.lockInfo}
          go={w.lockTeams}
          run={() => c.post("tubes-team-lock", { mode: "closed" })}
          onClose={() => setLockAsk(false)}
        />
      )}
    </div>
  );
}
