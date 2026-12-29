/** Laporan, tab Audit, for the audit right: who did what, newest first, 100 at a time. */
import { useEffect, useRef, useState } from "react";
import { getJson, tanggalPanjang } from "../../../lib/app";
import { isJenisAudit, JENIS_AUDIT, type JenisAudit } from "../../../lib/audit-jenis";
import { SLOT_MULAI } from "../../../lib/jadwal";
import type { FilterLaporan } from "../../../lib/laporan";
import { useSegar } from "../../../lib/siaran";
import Dialog from "../../v2/Dialog";
import StateView from "../../v2/StateView";
import { bantuAudit, kalimatAudit, type AuditKonteks, type AuditRow } from "../audit";
import { jamWib, tanggalWib } from "../data";
import type { Ctx } from "./umum";

interface Halaman {
  audit: AuditRow[];
  lagi: boolean;
  konteks: AuditKonteks;
}

/** `f`: with its dates worked out (`terapkan`). */
export default function Audit({ f, c }: { f: FilterLaporan; c: Ctx }) {
  const { t, l, lang, dir } = c;
  // ?audit=konsol (the Konsol PC's "Lihat Catatan") and ?audit=galat open on that kind.
  const [jenis, setJenis] = useState<JenisAudit | "all">(() => {
    const q = new URLSearchParams(location.search).get("audit");
    return isJenisAudit(q) ? q : "all";
  });
  const [h, setH] = useState<Halaman | null>(null);
  const [fail, setFail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rekam, setRekam] = useState<string | null>(null);
  const [ulang, setUlang] = useState(0);
  const segar = useSegar([
    "sesi",
    "jadwal",
    "tim",
    "nilai",
    "laporan",
    "akses",
    "bayar",
    "presentasi",
    "server",
    "kode",
    "roster",
  ]);
  const saring = new URLSearchParams(
    Object.entries({
      jenis: jenis === "all" ? "" : jenis,
      aktor: f.asisten === "all" ? "" : f.asisten,
      dari: f.dari ?? "",
      sampai: f.sampai ?? "",
    }).filter(([, v]) => v),
  ).toString();
  /** What the list on the screen answers, and whether older pages were added to it. */
  const kini = useRef({ saring: "", lanjut: false });

  const ambil = async (sebelum?: number) => {
    const d = await getJson<{ ok: boolean } & Halaman>(
      `/api/session/audit?${saring}${sebelum ? `&sebelum=${sebelum}` : ""}`,
    );
    if (!d.ok) throw new Error("audit");
    return d;
  };
  useEffect(() => {
    const baru = kini.current.saring !== saring;
    // New lines come in on top while only the first page is open; after "Muat Lagi" the list stays, so the reader keeps their place.
    if (!baru && kini.current.lanjut) return;
    if (baru) setH(null);
    kini.current = { saring, lanjut: false };
    setFail(false);
    let alive = true;
    ambil()
      .then((d) => alive && !kini.current.lanjut && setH(d))
      .catch(() => alive && setFail(true));
    return () => {
      alive = false;
    };
  }, [saring, segar, ulang]);

  const lagi = async () => {
    if (!h) return;
    setBusy(true);
    try {
      const d = await ambil(h.audit.at(-1)!.id);
      if (kini.current.saring === saring) {
        kini.current.lanjut = true;
        const k = h.konteks,
          x = d.konteks;
        setH({
          audit: [...h.audit, ...d.audit],
          lagi: d.lagi,
          konteks: {
            sesi: [...k.sesi, ...x.sesi],
            kelompok: [...k.kelompok, ...x.kelompok],
            jadwal: [...k.jadwal, ...x.jadwal],
            server: [...k.server, ...x.server],
          },
        });
      }
    } catch {
      window.Toast?.show(l.failed, "danger");
    }
    setBusy(false);
  };
  const b =
    h &&
    bantuAudit(
      lang,
      h.konteks,
      (nim) => dir.nama(nim),
      (s) => SLOT_MULAI[s] ?? "",
    );
  const siapa = (nim: string) =>
    nim === "sistem" ? t.audSistem : nim === "otomatis" ? "IRIS" : dir.nama(nim);

  return (
    <>
      <div className="tbar11">
        <div className="seg seg11" role="group" aria-label={t.audLabel}>
          {(["all", ...JENIS_AUDIT] as const).map((j) => (
            <button key={j} type="button" aria-pressed={jenis === j} onClick={() => setJenis(j)}>
              {t.aud[j]}
            </button>
          ))}
        </div>
      </div>
      {!h || !b ? (
        <StateView
          kind={fail ? "error" : "loading"}
          title={fail ? l.loadFail : l.loading}
          action={
            fail ? (
              <button type="button" className="btn" onClick={() => setUlang(ulang + 1)}>
                {t.retry}
              </button>
            ) : undefined
          }
        />
      ) : !h.audit.length ? (
        <StateView kind="empty" title={t.noAudit} />
      ) : (
        <section className="card" aria-label={l.tabs.audit}>
          <ol className="aud11">
            {h.audit.map((r) => {
              const k = kalimatAudit(r, b);
              const Ikon = k.icon;
              return (
                <li key={r.id} data-danger={k.danger || undefined}>
                  <span className="small mono">
                    {tanggalPanjang(tanggalWib(r.pada), lang)} · {jamWib(r.pada)}
                  </span>
                  <Ikon aria-hidden="true" />
                  <span>
                    <b>{siapa(r.aktorNim)}</b> {k.teks}
                  </span>
                  {k.transkrip && (
                    <button
                      type="button"
                      className="btn btn--small"
                      onClick={() => setRekam(k.transkrip!)}
                    >
                      {t.transkrip}
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
          {h.lagi && (
            <button
              type="button"
              className="btn"
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={() => void lagi()}
            >
              {t.more}
            </button>
          )}
        </section>
      )}
      {rekam !== null && (
        <Dialog
          open
          onClose={() => setRekam(null)}
          size="wide"
          title={t.transkripTitle}
          sub={t.transkripDesc}
          lang={lang}
        >
          <pre className="mono out10 out10--tall" tabIndex={0}>
            {rekam}
          </pre>
        </Dialog>
      )}
    </>
  );
}
