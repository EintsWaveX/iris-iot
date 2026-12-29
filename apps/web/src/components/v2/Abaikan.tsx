/**
 * Abaikan for every list of things that wait for a person (src/lib/abaikan.ts): the hook with what I put aside, the button on
 * a row, and the quiet line under the list that brings the put-aside rows back into view.
 */
import { createContext } from "react";
import { ArrowCounterClockwiseIcon, EyeSlashIcon } from "@phosphor-icons/react";
import { dict, getJson, postJson } from "../../lib/app";
import { usePollBersama } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";

const T = dict({
  id: {
    abaikan: "Abaikan",
    semua: (n: number) => `Abaikan Semua (${n})`,
    sudah: (n: number) => (n > 1 ? `${n} hal diabaikan.` : "Diabaikan."),
    kembali: "Tampilkan Lagi",
    lihat: (n: number) => `Lihat ${n} yang Diabaikan`,
    tutup: "Kembali ke yang Menunggu",
    gagal: "Tidak bisa sekarang. Coba lagi.",
  },
  en: {
    abaikan: "Ignore",
    semua: (n: number) => `Ignore All (${n})`,
    sudah: (n: number) => (n > 1 ? `${n} items ignored.` : "Ignored."),
    kembali: "Show Again",
    lihat: (n: number) => `Show ${n} Ignored`,
    tutup: "Back to What Is Waiting",
    gagal: "Not possible right now. Try again.",
  },
  zh: {
    abaikan: "忽略",
    semua: (n: number) => `全部忽略（${n}）`,
    sudah: (n: number) => (n > 1 ? `已忽略 ${n} 项。` : "已忽略。"),
    kembali: "重新显示",
    lihat: (n: number) => `查看已忽略的 ${n} 项`,
    tutup: "返回待办",
    gagal: "现在不行。再试一次。",
  },
});

export interface Abai {
  lang: Lang;
  /** What I put aside is known (or cannot be read: then everything shows). */ siap: boolean;
  punya: (kunci: string) => boolean;
  semua: string[];
  setel: (kunci: string[], abai: boolean) => Promise<void>;
}

export function useAbaikan(lang: Lang): Abai {
  const poll = usePollBersama(
    "abaikan",
    () => getJson<{ ok: boolean; kunci?: string[] }>("/api/session/abaikan"),
    300_000,
  );
  const semua = poll.data?.kunci ?? [];
  const punya = new Set(semua);
  const setel = async (kunci: string[], abai: boolean): Promise<void> => {
    const r = await postJson<{ ok: boolean }>("/api/session/abaikan", { kunci, abai }).catch(
      () => ({ ok: false }),
    );
    if (!r.ok) return window.Toast?.show(T[lang].gagal, "danger");
    poll.refresh();
    if (abai)
      window.Toast?.show(T[lang].sudah(kunci.length), "ok", {
        undo: () => void setel(kunci, false),
      });
  };
  return { lang, siap: !!poll.data || poll.errors > 0, punya: (k) => punya.has(k), semua, setel };
}

/** For rows drawn deep inside a list: the keys of the page being shown; any other row draws nothing. */
export const AbaiCtx = createContext<{ abai: Abai; tampil: Set<string> } | null>(null);

export function TombolAbaikan({ abai, kunci }: { abai: Abai; kunci: string | string[] }) {
  const t = T[abai.lang];
  const daftar = [kunci].flat();
  const ya = daftar.every(abai.punya);
  const Ikon = ya ? ArrowCounterClockwiseIcon : EyeSlashIcon;
  return (
    <button
      type="button"
      className="btn btn--small btn--ghost abai"
      onClick={() => void abai.setel(daftar, !ya)}
    >
      <Ikon aria-hidden="true" />
      {ya ? t.kembali : t.abaikan}
    </button>
  );
}

export function AbaikanSemua({ abai, kunci }: { abai: Abai; kunci: string[] }) {
  return kunci.length > 1 ? (
    <button
      type="button"
      className="btn btn--small btn--ghost"
      onClick={() => void abai.setel(kunci, true)}
    >
      <EyeSlashIcon aria-hidden="true" />
      {T[abai.lang].semua(kunci.length)}
    </button>
  ) : null;
}

/** "Lihat 3 yang Diabaikan"; nothing when nothing is put aside. */
export function LihatDiabaikan({
  abai,
  n,
  buka,
  setBuka,
}: {
  abai: Abai;
  n: number;
  buka: boolean;
  setBuka: (b: boolean) => void;
}) {
  const t = T[abai.lang];
  return n ? (
    <button
      type="button"
      className="btn btn--small btn--ghost abai__lihat"
      aria-expanded={buka}
      onClick={() => setBuka(!buka)}
    >
      {buka ? t.tutup : t.lihat(n)}
    </button>
  ) : null;
}
