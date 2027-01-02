/**
 * Ending a session: "Akhiri" opens a recap first, listing what is
 * still open (missing scores per group, groups without notes, stuck blanks,
 * my groups not yet sent with Kirim Nilai, the Module 4 hotspot), each one a
 * button that jumps straight to it. "Batalkan sesi" lives here too, behind
 * its own confirm.
 *
 * The recap is the confirmation: its end button is held, not a second
 * dialog on top. v2: a bar of what is settled, one card
 * per check (open ones first, each with its count and group chips), Batalkan
 * Sesi behind its own confirm.
 */
import { useState, type CSSProperties, type ReactNode } from "react";
import {
    BellIcon,
    CheckCircleIcon,
    CodeIcon,
    ExamIcon,
    UploadSimpleIcon,
    UserCheckIcon,
    WifiHighIcon,
} from "@phosphor-icons/react";
import Dialog from "../ui/Dialog";
import HoldButton from "../ui/HoldButton";
import { BAND } from "./bandStrings";
import { postJson } from "../../lib/app";
import type { Lang } from "../../lib/language";
import type { Part } from "../../lib/console/tasks";
import { pesan, type Strings } from "./strings";
import type { NilaiData, GroupRow, SesiRunning, Stuck } from "./types";
import { N } from "../shell/nilaiStrings";
import { tampil } from "../../lib/session/group-number";

interface Cek {
    key: string;
    ok: boolean;
    title: string;
    icon: ReactNode;
    /** The count on an open card. */
    n?: number;
    body?: ReactNode;
}

export default function EndFlow({
    t,
    lang,
    open,
    onOpenChange,
    sesi,
    groups,
    stuck,
    nilai,
    meNim,
    onJumpGroup,
    onEnded,
    onMarkAbsent,
}: {
    t: Strings;
    lang: Lang;
    open: boolean;
    onOpenChange: (o: boolean) => void;
    sesi: SesiRunning;
    groups: GroupRow[];
    stuck: Stuck[];
    nilai: NilaiData | null;
    /** The signed-in Asisten, whose unsent groups are listed (Lupa Input Nilai) */
    meNim: string;
    /** Opens a group on the part that settles the check. */
    onJumpGroup: (id: number, part: Part) => void;
    onEnded: (kind: "end" | "cancel") => void;
    /** Marks these NIMs Tidak Hadir; resolves when every request settled */
    onMarkAbsent: (nims: string[]) => Promise<void>;
}) {
    const [confirmCancel, setConfirmCancel] = useState(false);
    const [marking, setMarking] = useState(false);
    const [yakin, setYakin] = useState(false);
    const [ending, setEnding] = useState(false);

    // Who signed in this session; the rest never came, and only need marking.
    const hadir = new Set(groups.flatMap((g) => g.anggota.filter((a) => a.hadir).map((a) => a.nim)));
    const absentees = (nilai?.kelompok ?? []).flatMap((k) =>
        k.anggota.filter((a) => !hadir.has(a.nim) && !a.absen && !a.lengkap).map((a) => a.nim),
    );
    const missing = (nilai?.kelompok ?? [])
        .map((k) => ({ k, n: k.anggota.filter((a) => !a.lengkap && hadir.has(a.nim)).length }))
        .filter((x) => x.n > 0);
    const missingTotal = missing.reduce((a, x) => a + x.n, 0);
    const noNotes = groups.filter((g) => g.sesiAktif && !g.catatan?.trim());
    const stuckGroups = [...new Set(stuck.map((s) => s.kelompokId))];
    // My groups not sent with Kirim Nilai yet: ending is still allowed, the
    // reminders take over (Lupa Input Nilai).
    const belumKirim = (nilai?.kelompok ?? []).filter(
        (k) => nilai?.pemilik[k.id] === meNim && !nilai?.terkirim[k.nomor],
    );
    const n18 = N[lang];
    const b = BAND[lang];

    function jump(id: number, part: Part) {
        onOpenChange(false);
        onJumpGroup(id, part);
    }

    async function doEnd(kind: "end" | "cancel") {
        try {
            const r =
                kind === "end"
                    ? await postJson<{ ok: boolean; kode?: string }>("/api/session/end", {})
                    : await postJson<{ ok: boolean; kode?: string }>("/api/session/cancel", {
                          sesiId: sesi.id,
                      });
            if (!r.ok) {
                window.Toast?.show(pesan(t, r.kode), "danger");
                return false;
            }
            window.Toast?.show(kind === "end" ? t.ended : t.cancelled, "ok");
            onOpenChange(false);
            onEnded(kind);
            return true;
        } catch {
            window.Toast?.show(t.fail, "danger");
            return false;
        }
    }

    const chips = (ids: number[], part: Part) => (
        <span className="flex flex-wrap gap-1.5">
            {ids.map((id) => {
                const g = groups.find((x) => x.id === id);
                if (!g) return null;
                return (
                    <button
                        key={id}
                        type="button"
                        className="gchip"
                        style={{ "--g": `var(--group-${tampil(g.nomor)})` } as CSSProperties}
                        onClick={() => jump(id, part)}
                    >
                        {t.groupShort(g.nomor)}
                    </button>
                );
            })}
        </span>
    );

    const cek: Cek[] = [
        ...(absentees.length > 0
            ? [
                  {
                      key: "absen",
                      ok: false,
                      title: b.endAbsen,
                      icon: <UserCheckIcon />,
                      n: absentees.length,
                      body: (
                          <span className="acts">
                              <button
                                  type="button"
                                  className={`btn btn--small${yakin ? " btn--danger" : ""}`}
                                  disabled={marking}
                                  onClick={async () => {
                                      if (!yakin) return setYakin(true);
                                      setMarking(true);
                                      try {
                                          await onMarkAbsent(absentees);
                                      } finally {
                                          setMarking(false);
                                          setYakin(false);
                                      }
                                  }}
                              >
                                  {yakin ? b.endYakin(absentees.length) : b.endTandai}
                              </button>
                          </span>
                      ),
                  },
              ]
            : []),
        {
            key: "nilai",
            ok: missingTotal === 0,
            title: missingTotal === 0 ? t.chkScoresOk : t.chkScores,
            icon: <ExamIcon />,
            n: missingTotal,
            body: missingTotal > 0 && (
                <>
                    <p className="small">{t.chkMissing(missingTotal)}</p>
                    {chips(
                        missing.map((x) => x.k.id),
                        "nilai",
                    )}
                </>
            ),
        },
        {
            key: "kirim",
            ok: belumKirim.length === 0,
            title: belumKirim.length ? n18.akhiriJudul(belumKirim.length) : n18.akhiriOk,
            icon: <UploadSimpleIcon />,
            body: belumKirim.length > 0 && (
                <>
                    <p className="small">{n18.akhiriBelum}</p>
                    {chips(
                        belumKirim.map((k) => k.id),
                        "nilai",
                    )}
                </>
            ),
        },
        {
            key: "macet",
            ok: stuckGroups.length === 0,
            title: stuckGroups.length ? t.chkStuck : t.chkStuckOk,
            icon: <CodeIcon />,
            n: stuckGroups.length,
            body: stuckGroups.length > 0 && chips(stuckGroups, "blank"),
        },
        {
            key: "catatan",
            ok: noNotes.length === 0,
            title: noNotes.length ? t.chkNotes : t.chkNotesOk,
            icon: <BellIcon />,
            n: noNotes.length,
            body:
                noNotes.length > 0 &&
                chips(
                    noNotes.map((g) => g.id),
                    "anggota",
                ),
        },
        ...(sesi.modul === 4 && sesi.butuhAp ? [{ key: "ap", ok: true, title: t.chkAp, icon: <WifiHighIcon /> }] : []),
    ];
    const terbuka = cek.filter((c) => !c.ok);
    const beres = cek.filter((c) => c.ok);

    const urut = [...terbuka, ...beres];
    return (
        <div className="v2">
            <Dialog
                open={open}
                onClose={() => !ending && onOpenChange(false)}
                title={t.end}
                sub={b.endSub}
                size="wide"
                lang={lang}
                actions={
                    <>
                        <button type="button" className="btn btn--text-danger" onClick={() => setConfirmCancel(true)}>
                            {b.batalSesi}
                        </button>
                        <button type="button" className="btn" onClick={() => onOpenChange(false)}>
                            {b.kembali}
                        </button>
                        <HoldButton
                            label={t.holdEnd}
                            disabled={ending}
                            onHeld={async () => {
                                setEnding(true);
                                await doEnd("end");
                                setEnding(false);
                            }}
                        />
                    </>
                }
            >
                <div className="endsum">
                    <div
                        className="progress flex-1 [--c:var(--ok)]"
                        role="img"
                        aria-label={b.endBeres(beres.length, cek.length)}
                    >
                        <i style={{ "--w": `${(beres.length / cek.length) * 100}%` } as CSSProperties} />
                    </div>
                    <b>{b.endBeres(beres.length, cek.length)}</b>
                </div>
                <ul className="m-0 p-0 list-none grid grid-cols-2 gap-3 max-tablet:grid-cols-1">
                    {urut.map((c) => (
                        <li key={c.key} className="endc" data-tone={c.ok ? "ok" : "warn"}>
                            <span className="tile" aria-hidden="true">
                                {c.ok ? <CheckCircleIcon /> : c.icon}
                            </span>
                            <div className="grid gap-2 content-start min-w-0">
                                <b className="flex items-center gap-2 font-semibold text-[1.02rem]">
                                    {c.title}
                                    {!c.ok && !!c.n && (
                                        <span className="n" data-tone="warn">
                                            {c.n}
                                        </span>
                                    )}
                                </b>
                                {c.body}
                            </div>
                        </li>
                    ))}
                </ul>
                <p className="small m-0">{b.endNote}</p>
            </Dialog>
            <Dialog
                open={confirmCancel}
                onClose={() => setConfirmCancel(false)}
                title={t.cancelTitle}
                lang={lang}
                actions={
                    <>
                        <button type="button" className="btn" onClick={() => setConfirmCancel(false)}>
                            {b.kembali}
                        </button>
                        <button
                            type="button"
                            className="btn btn--danger"
                            disabled={ending}
                            onClick={async () => {
                                if (await doEnd("cancel")) setConfirmCancel(false);
                            }}
                        >
                            {b.batalSesi}
                        </button>
                    </>
                }
            >
                <p>{t.cancelBody}</p>
            </Dialog>
        </div>
    );
}
