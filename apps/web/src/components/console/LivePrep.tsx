/**
 * Preparation while a session runs (Phase 9, mockup c-run › Persiapan):
 *
 * - Teaching This Slot: everyone on the slot today (regular, substitute,
 *   volunteer, excused), the groups they hold, and when they turned up.
 *   A volunteer's offer is accepted or declined here; anyone missing can be
 *   marked present.
 * - The attendance line, with Module Access and Slides (the full
 *   Preparation tabs).
 * - One card per group: its assistant (the same picker and reason dialog
 *   as the roster tab) and its members with their sign-in time, or Mark
 *   Here. A member is dragged to another group, or moved with Left and
 *   Right on the keyboard; they sign in again and land there.
 *
 * Data: GET /api/session/hadir every 10 s (api/_lib/sesi-hadir.ts).
 */
import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import DragLayer from "../ui/DragLayer";
import {
  CaretRightIcon,
  DotsSixVerticalIcon,
  HandHeartIcon,
  UserIcon,
  UserSwitchIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import Pill from "../ui/Pill";
import Dialog from "../ui/Dialog";
import { getJson, jamMenit, namaKelompok, postJson } from "../../lib/app";
import TambahPraktikan from "./TambahPraktikan";
import { usePoll } from "../../lib/hooks";
import { kelompokLabel } from "../../lib/labels";
import type { Lang } from "../../lib/kelas";
import { pesan, type Strings } from "./strings";
import { AssistantPicker, usePairing } from "./PrepView";
import HadirTrack, { StatusPill, bayarBaris, type HadirSlot } from "./HadirTrack";
import { GeserJam, UbahStatus } from "./HadirDialogs";
import type { Penugasan, SesiRunning } from "./types";
import { tampil } from "../../lib/nomor-tampil";

type Jenis = "tetap" | "pengganti" | "sukarela" | "izin";

interface Mengajar {
  nim: string;
  kode: string;
  nama: string;
  jenis: Jenis;
  pegang: number[];
  hadirPada: string | null;
  alasan?: string | null;
  tugasId?: number;
  status?: "diminta" | "diterima" | "ditolak";
}

interface Anggota {
  nim: string;
  nama: string;
  masukPada: string | null;
  manual: boolean;
  /** Moved here for this session only: the group they came from. */
  asal?: number;
}

interface Kelompok {
  id: number;
  nomor: number;
  nama: string;
  aktif: boolean;
  anggota: Anggota[];
}

interface Hadir {
  ok: boolean;
  kode?: string;
  mengajar: Mengajar[];
  kelompok: Kelompok[];
  /** Phase 18: each Asisten's standing against the slot's clock; null for TOT. */
  hadir?: HadirSlot | null;
}

const KIND: Record<Jenis, { tone?: string; icon: typeof UserIcon }> = {
  tetap: { icon: UserIcon },
  pengganti: { tone: "warn", icon: UserSwitchIcon },
  sukarela: { tone: "violet", icon: HandHeartIcon },
  izin: { tone: "danger", icon: XCircleIcon },
};

export default function LivePrep({
  t,
  lang,
  sesi,
  assign,
  meNim,
  hakHadir,
  onChanged,
  onOpen,
}: {
  t: Strings;
  lang: Lang;
  sesi: SesiRunning;
  assign: Penugasan | null;
  meNim: string;
  /** The hadir right: may change their own status when PJ. */
  hakHadir: boolean;
  onChanged: () => void;
  /** Opens one of the full Preparation tabs. */
  onOpen: (tab: "akses" | "slides") => void;
}) {
  const l = t.lp;
  const poll = usePoll(() => getJson<Hadir>("/api/session/hadir"), 60_000, true, [
    "sesi",
    "roster",
    "hadir",
  ]);
  const data = poll.data?.ok ? poll.data : null;
  const pair = usePairing({
    t,
    lang,
    sesi,
    assign,
    meNim,
    onChanged: () => {
      onChanged();
      poll.refresh();
    },
  });
  const [drag, setDrag] = useState<Anggota | null>(null);
  const [tambah, setTambah] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  async function kirim(body: Record<string, unknown>, ok: string) {
    try {
      const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/hadir", body);
      if (!r.ok) return window.Toast?.show(pesan(t, r.kode), "danger");
      window.Toast?.show(ok, "ok");
      poll.refresh();
      onChanged();
    } catch {
      window.Toast?.show(t.fail, "danger");
    }
  }

  async function jawab(m: Mengajar, terima: boolean) {
    try {
      const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/penugasan", {
        aksi: "konfirmasi",
        id: m.tugasId,
        terima,
      });
      if (!r.ok) return window.Toast?.show(pesan(t, r.kode), "danger");
      window.Toast?.show(terima ? l.accepted(m.kode) : l.declined, terima ? "ok" : undefined);
      poll.refresh();
    } catch {
      window.Toast?.show(t.fail, "danger");
    }
  }

  const groups = data?.kelompok ?? [];
  const nomorOf = new Map<string, number>();
  for (const g of groups) for (const m of g.anggota) nomorOf.set(m.nim, g.nomor);
  const semua = groups.flatMap((g) => g.anggota);
  const hadir = semua.filter((m) => m.masukPada).length;

  // Rosters are final (2026-10-07): a move is for this session only, asked
  // with a reason first, and undone when the session ends.
  const [mau, setMau] = useState<{ m: Anggota; dari: number; ke: number } | null>(null);
  const [alasan, setAlasan] = useState("");
  const pindah = (m: Anggota, ke: number) => {
    const g = groups.find((x) => x.nomor === ke);
    const dari = nomorOf.get(m.nim);
    if (!g || !g.aktif || dari === undefined || dari === ke) return;
    setAlasan("");
    setMau({ m, dari, ke });
  };
  const pindahkan = async () => {
    if (!mau || alasan.trim().length < 5) return;
    const { m, ke } = mau;
    setMau(null);
    await kirim({ aksi: "pindah", nim: m.nim, ke, alasan: alasan.trim() }, l.moved(m.nama, ke));
  };

  function onDragStart(e: DragStartEvent) {
    setDrag(semua.find((m) => m.nim === e.active.id) ?? null);
  }
  function onDragEnd(e: DragEndEvent) {
    setDrag(null);
    const m = semua.find((x) => x.nim === e.active.id);
    const ke = e.over ? Number(String(e.over.id).slice(2)) : NaN;
    if (m && Number.isInteger(ke)) pindah(m, ke);
  }
  function onKey(e: KeyboardEvent<HTMLElement>, m: Anggota) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const urut = groups.filter((g) => g.aktif).map((g) => g.nomor);
    const i = urut.indexOf(nomorOf.get(m.nim) ?? 0);
    const ke = urut[i + (e.key === "ArrowLeft" ? -1 : 1)];
    if (ke) pindah(m, ke);
  }

  const mengajar = data?.mengajar ?? [];
  const hd = data?.hadir ?? null;
  const baris = new Map((hd?.baris ?? []).map((b) => [b.nim, b]));
  const [geserBuka, setGeserBuka] = useState(false);
  const [ubahRow, setUbahRow] = useState<string | null>(null);
  const h = l.hd;

  /** A PJ action on the slot; true when it was saved. */
  async function pj(body: Record<string, unknown>, ok: string): Promise<boolean> {
    try {
      const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/hadir", {
        ...body,
        kunci: hd?.kunci,
      });
      if (!r.ok) {
        window.Toast?.show(pesan(t, r.kode), "danger");
        return false;
      }
      window.Toast?.show(ok, "ok");
      poll.refresh();
      onChanged();
      return true;
    } catch {
      window.Toast?.show(t.fail, "danger");
      return false;
    }
  }
  const kodeDari = (nim: string) => mengajar.find((m) => m.nim === nim)?.kode ?? nim;
  const jamBase = hd ? jamMenit(hd.base) : "";
  const jamNormal = hd?.geser?.dari ?? jamBase;

  return (
    <div className="stack liveprep">
      <section className="panel">
        <div className="panel__head">
          <div className="stack" style={{ gap: 2 }}>
            <h2 className="panel__title">{l.teach}</h2>
            <span className="hint">{l.teachHint}</span>
          </div>
          {hd && (
            <span className="row teachhead">
              {hd.pj && (
                <span className="teachpj">
                  <span className="field__label">{h.pj}</span>
                  <b>{kodeDari(hd.pj)}</b>
                </span>
              )}
              {hd.bolehPj && (
                <button type="button" className="btn btn--sm" onClick={() => setGeserBuka(true)}>
                  {hd.geser ? h.geserUbah : h.geser}
                </button>
              )}
            </span>
          )}
        </div>
        {hd && <HadirTrack h={h} hadir={hd} />}
        {!data ? (
          <span className="skeleton" style={{ height: 120 }} />
        ) : mengajar.length === 0 ? (
          <p className="hint">{t.noSchedule}</p>
        ) : (
          <div className="teachrows">
            {mengajar.map((m) => {
              const k = KIND[m.jenis];
              const Ic = k.icon;
              const menunggu = m.jenis === "sukarela" && m.status === "diminta";
              const b = baris.get(m.nim);
              const bayar = b ? bayarBaris(h, b, hd?.potongan) : null;
              // A judged row's own check-in: the time and Tandai Hadir follow its status pill.
              const hadirPada = b ? b.hadirPada : m.hadirPada;
              return (
                <div key={m.nim} className="teachrow" data-wait={menunggu ? "yes" : undefined}>
                  <span className={`pill${k.tone ? ` pill--${k.tone}` : ""}`}>
                    <Ic size={14} aria-hidden="true" />
                    {l.kind[m.jenis]}
                  </span>
                  <span className="stack" style={{ gap: 0, minWidth: 0 }}>
                    <b>
                      {m.nama} ({m.kode})
                    </b>
                    <span className="hint">
                      {m.jenis === "izin"
                        ? l.izin(m.alasan ?? null)
                        : menunggu
                          ? l.offer
                          : m.pegang.length
                            ? l.holds(m.pegang)
                            : l.noGroup}
                    </span>
                  </span>
                  {menunggu ? (
                    <>
                      <span className="teachrow__gap" />
                      <span className="pill pill--warn teachrow__st">{l.pending}</span>
                      <span className="row teachrow__act">
                        <button
                          type="button"
                          className="btn btn--sm btn--ghost"
                          onClick={() => void jawab(m, false)}
                        >
                          {l.decline}
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm btn--primary"
                          onClick={() => void jawab(m, true)}
                        >
                          {l.accept}
                        </button>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="stack teachrow__time" style={{ gap: 0 }}>
                        <span className="hint num">
                          {hadirPada
                            ? l.here(jamMenit(hadirPada))
                            : !b
                              ? l.absent
                              : m.jenis === "izin" || b.status === "izin"
                                ? ""
                                : h.notYet}
                        </span>
                        {b?.ubah?.alasan && (
                          <span className="hint">{h.changedBy(b.ubah.alasan)}</span>
                        )}
                      </span>
                      {b && b.status !== "lepas" ? (
                        <span className="stack teachrow__st" style={{ gap: 2 }}>
                          <StatusPill h={h} s={b.status} menit={b.menit} />
                          <span className="hadirpay" data-tone={bayar?.tone || undefined}>
                            {bayar?.tx}
                          </span>
                        </span>
                      ) : (
                        <span className="teachrow__st" />
                      )}
                      <span className="row teachrow__act">
                        {hd?.bolehPj && !hadirPada && m.jenis !== "izin" && (
                          <button
                            type="button"
                            className="btn btn--sm btn--ghost"
                            onClick={() =>
                              void kirim({ aksi: "asisten", nim: m.nim }, l.marked(m.nama))
                            }
                          >
                            {l.mark}
                          </button>
                        )}
                        {hd?.bolehPj &&
                          b &&
                          b.status !== "lepas" &&
                          (m.nim !== meNim || hakHadir) && (
                            <button
                              type="button"
                              className="btn btn--sm btn--ghost"
                              onClick={() => setUbahRow(m.nim)}
                            >
                              {h.ubah}
                              <CaretRightIcon
                                size={16}
                                weight="bold"
                                className="btn__go"
                                aria-hidden="true"
                              />
                            </button>
                          )}
                      </span>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {hd?.ambilAlih.map((a) => {
          const kode = kodeDari(a.nim);
          return (
            <div key={`${a.nim}:${a.kelompok ?? ""}`} className="banner banner--warn hadiraa">
              <span className="stack grow" style={{ gap: 2 }}>
                <b>{h.aaTitle(kode, a.kelompok, kodeDari(a.oleh))}</b>
                <span>{h.aaBody(kode)}</span>
              </span>
              {hd.bolehPj ? (
                <span className="row hadiraa__acts">
                  <button
                    type="button"
                    className="btn btn--sm btn--ghost"
                    onClick={() => void pj({ aksi: "aa", nim: a.nim, izin: false }, h.aaKept(kode))}
                  >
                    {h.aaKeep}
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm btn--primary"
                    onClick={() =>
                      void pj({ aksi: "aa", nim: a.nim, izin: true }, h.aaMarked(kode))
                    }
                  >
                    {h.aaIzin}
                  </button>
                </span>
              ) : (
                <span className="hint">{h.aaWait}</span>
              )}
            </div>
          );
        })}
      </section>

      {hd && (
        <>
          <GeserJam
            t={t}
            lang={lang}
            open={geserBuka}
            onOpenChange={setGeserBuka}
            normal={jamNormal}
            sekarang={jamBase}
            alasanAwal={hd.geser?.alasan ?? ""}
            onSave={(jam, alasan) =>
              pj({ aksi: "geser", jam, alasan }, jam ? h.gDone(jam) : h.gBackDone(jamNormal))
            }
          />
          <UbahStatus
            t={t}
            lang={lang}
            row={ubahRow ? (baris.get(ubahRow) ?? null) : null}
            base={hd.base}
            potongan={hd.potongan}
            sesiLabel={sesi.slot ? h.uSesi(sesi.slot) : ""}
            onOpenChange={(o) => !o && setUbahRow(null)}
            onSave={(body) =>
              pj(
                { aksi: "status", nim: ubahRow, ...body },
                h.uDone(baris.get(ubahRow ?? "")?.kode ?? ""),
              )
            }
          />
        </>
      )}

      <div className="liveprep__bar">
        <span className="pill pill--ok">{l.count(hadir, semua.length)}</span>
        <span className="hint grow">{l.countHint}</span>
        <button type="button" className="btn btn--sm" onClick={() => setTambah(true)}>
          {l.addStudent}
        </button>
        <button type="button" className="btn btn--inverse btn--sm" onClick={() => onOpen("akses")}>
          {l.access}
        </button>
        <button type="button" className="btn btn--inverse btn--sm" onClick={() => onOpen("slides")}>
          {l.slides}
        </button>
      </div>

      <Dialog
        open={!!mau}
        onOpenChange={(o) => !o && setMau(null)}
        title={l.moveTitle}
        description={mau ? l.moveDesc(mau.m.nama, mau.dari, mau.ke) : undefined}
        size="sm"
        lang={lang}
        actions={
          <>
            <button type="button" className="btn" onClick={() => setMau(null)}>
              {t.cancel}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={alasan.trim().length < 5}
              onClick={() => void pindahkan()}
            >
              {l.moveGo}
            </button>
          </>
        }
      >
        <div className="stack stack--sm">
          <p className="hint">{l.moveNote}</p>
          <label className="field">
            <span className="field__label">{l.moveReason}</span>
            <input
              id="pindah-alasan"
              className="field__input"
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder={l.moveReasonPh}
              maxLength={300}
              autoFocus
            />
          </label>
        </div>
      </Dialog>

      <TambahPraktikan
        lang={lang}
        open={tambah}
        onOpenChange={setTambah}
        groups={groups}
        onAdded={() => {
          poll.refresh();
          onChanged();
        }}
      />

      <DndContext
        sensors={sensors}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDrag(null)}
      >
        <div className="livegrid">
          {!data
            ? [1, 2, 3].map((i) => <span key={i} className="skeleton" style={{ height: 220 }} />)
            : groups.map((g) => {
                const nim = pair.byGroup.get(g.id) ?? null;
                const a = nim ? (assign?.asisten.find((x) => x.nim === nim) ?? null) : null;
                // The first pairing this session, when it has changed since.
                const awal = pair.awalOf(g.id);
                const awalKode = awal && awal !== nim ? pair.byNim.get(awal)?.kode : null;
                return (
                  <GroupDrop key={g.id} g={g}>
                    <div className="rgroup__head">
                      <span className="row" style={{ gap: 8 }}>
                        <Pill group={g.nomor}>{kelompokLabel(g.nomor, lang)}</Pill>
                        <b>{namaKelompok(g.nomor, g.nama)}</b>
                      </span>
                      <span className="hint num">
                        {g.anggota.filter((m) => m.masukPada).length}/{g.anggota.length}
                      </span>
                    </div>
                    <div className="pairrow">
                      <span className="field__label">{l.asisten}</span>
                      <AssistantPicker
                        t={t}
                        value={a}
                        me={meNim}
                        assign={assign}
                        slotIndex={g.nomor - 1}
                        onPick={(x) => pair.pick(g, x)}
                      />
                      {awalKode && <span className="hint">{l.awal(awalKode)}</span>}
                    </div>
                    <div className="mlist">
                      {g.anggota.map((m) => (
                        <MemberRow
                          key={m.nim}
                          m={m}
                          t={t}
                          onKey={onKey}
                          onMark={() =>
                            void kirim({ aksi: "praktikan", nim: m.nim }, l.marked(m.nama))
                          }
                        />
                      ))}
                      {g.anggota.length === 0 && <div className="mlist__empty">{l.empty}</div>}
                    </div>
                  </GroupDrop>
                );
              })}
        </div>
        <DragLayer>
          {drag && (
            <div className="mrow" data-lifted="yes">
              <DotsSixVerticalIcon size={16} aria-hidden="true" className="mrow__grip" />
              <span className="mrow__who">
                <span className="mrow__name">{drag.nama}</span>
                <span className="mrow__nim num">{drag.nim}</span>
              </span>
            </div>
          )}
        </DragLayer>
      </DndContext>
      {pair.dialog}
    </div>
  );
}

function GroupDrop({ g, children }: { g: Kelompok; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `g-${g.nomor}`, disabled: !g.aktif });
  return (
    <section
      ref={setNodeRef}
      className="rgroup"
      style={{ "--g": `var(--group-${tampil(g.nomor)})` } as CSSProperties}
      data-off={g.aktif ? undefined : "yes"}
      data-over={isOver ? "yes" : undefined}
    >
      {children}
    </section>
  );
}

function MemberRow({
  m,
  t,
  onKey,
  onMark,
}: {
  m: Anggota;
  t: Strings;
  onKey: (e: KeyboardEvent<HTMLElement>, m: Anggota) => void;
  onMark: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: m.nim });
  return (
    <div
      ref={setNodeRef}
      className="mrow"
      data-dragging={isDragging ? "yes" : undefined}
      {...attributes}
      {...listeners}
      aria-description={t.lp.rowHint}
      onKeyDown={(e) => onKey(e, m)}
    >
      <DotsSixVerticalIcon size={16} aria-hidden="true" className="mrow__grip" />
      <span className="mrow__who">
        <span className="mrow__name">{m.nama}</span>
        <span className="mrow__nim num">{m.nim}</span>
      </span>
      {m.asal !== undefined && <span className="pill pill--warn">{t.lp.temp(m.asal)}</span>}
      {m.masukPada ? (
        <span className="pill pill--ok num">{jamMenit(m.masukPada)}</span>
      ) : (
        <span
          className="nodrag"
          onKeyDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button type="button" className="btn btn--sm btn--ghost" onClick={onMark}>
            {t.lp.mark}
          </button>
        </span>
      )}
    </div>
  );
}
