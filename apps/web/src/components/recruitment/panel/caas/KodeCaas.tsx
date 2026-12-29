/** The sign-in of one CaAs, for the Panitia: their Kode CaAs, Ganti Kode (a code that got out: the old one stops working on every device) and Buka Kunci (too many wrong codes). */
import { useState } from "react";
import { dict, href } from "../../../../lib/app";
import type { Lang } from "../../../../lib/kelas";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import type { AccountResetResponse } from "../../../../lib/recruitment/types";
import Confirm from "../../../v2/Confirm";
import Dialog from "../../../v2/Dialog";
import { PN } from "../panelStrings";

const T = dict({
  id: {
    title: "Kode CaAs",
    masuk: "Masuk dengan NIM dan kode ini.",
    belum: "Belum punya kode, jadi belum bisa masuk.",
    ganti: "Ganti Kode",
    buat: "Buat Kode",
    tanyaT: "Ganti Kode CaAs?",
    tanyaD:
      "Kode lama langsung tidak berlaku dan semua perangkatnya keluar. Kirim kode barunya lewat chat pribadi.",
    baruT: "Kode CaAs Baru",
    baruD: "Kirim ke CaAs lewat chat pribadi.",
    buka: "Buka Kunci",
    bukaOk: "Kuncinya dibuka. CaAs bisa mencoba lagi.",
    habis:
      "Kodenya tidak bisa dibuat: prodinya belum diisi, atau semua kode huruf itu sudah terpakai.",
    hak: "Hanya Ketua dan Admin yang bisa.",
    gagal: "Belum berhasil. Coba lagi.",
    batal: "Batal",
    tutup: "Selesai",
  },
  en: {
    title: "CaAs Code",
    masuk: "Signs in with the NIM and this code.",
    belum: "No code yet, so they cannot sign in.",
    ganti: "Change Code",
    buat: "Make a Code",
    tanyaT: "Change the CaAs code?",
    tanyaD:
      "The old code stops working at once and every device is signed out. Send the new one in a private chat.",
    baruT: "New CaAs Code",
    baruD: "Send it to the CaAs in a private chat.",
    buka: "Unlock",
    bukaOk: "Unlocked. The CaAs can try again.",
    habis: "No code could be made: the programme is empty, or every code of that letter is taken.",
    hak: "Only the Ketua and Admin can do this.",
    gagal: "That did not work. Try again.",
    batal: "Cancel",
    tutup: "Done",
  },
  zh: {
    title: "CaAs 代码",
    masuk: "用学号和这个代码登录。",
    belum: "还没有代码，所以不能登录。",
    ganti: "更换代码",
    buat: "生成代码",
    tanyaT: "更换 CaAs 代码？",
    tanyaD: "旧代码会立即失效，所有设备都会退出登录。请通过私聊发送新代码。",
    baruT: "新的 CaAs 代码",
    baruD: "请通过私聊发给 CaAs。",
    buka: "解锁",
    bukaOk: "已解锁，CaAs 可以再试。",
    habis: "无法生成代码：专业未填写，或该字母的代码已用完。",
    hak: "只有主席和管理员可以操作。",
    gagal: "没有成功，请再试一次。",
    batal: "取消",
    tutup: "完成",
  },
});

/** The code in large type, and the whole message to send with it. */
export function KodeBesar({ lang, nim, kode }: { lang: Lang; nim: string; kode: string }) {
  const t = PN[lang].tambah;
  async function salin() {
    try {
      await navigator.clipboard.writeText(
        t.akunTeks(nim, kode, `${location.host}${href(lang, "/login")}?caas=1`),
      );
      window.Toast?.show(t.tersalin, "ok");
    } catch {
      window.Toast?.show(t.salinGagal, "warn");
    }
  }
  return (
    <div className="pan-kirim">
      <b className="pan-kode">{kode}</b>
      <button type="button" className="btn" onClick={() => void salin()}>
        {t.salin}
      </button>
    </div>
  );
}

export default function KodeCaas({
  lang,
  nim,
  kode,
  onGanti,
}: {
  lang: Lang;
  nim: string;
  kode: string | null;
  /** Their code changed: read them again. */ onGanti(): void;
}) {
  const t = T[lang];
  const [tanya, setTanya] = useState(false);
  const [baru, setBaru] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);

  async function kirim(aksi: "account-reset" | "account-unlock") {
    setSibuk(true);
    const r = await recPost<AccountResetResponse>(aksi, { nim });
    setSibuk(false);
    setTanya(false);
    if (isFail(r))
      return window.Toast?.show(
        r.kode === "kode_habis" ? t.habis : r.kode === "tanpa_hak" ? t.hak : t.gagal,
        "danger",
      );
    if (aksi === "account-unlock") return window.Toast?.show(t.bukaOk, "ok");
    setBaru(r.kode);
    onGanti();
  }

  return (
    <>
      <h3>{t.title}</h3>
      <div className="ed__row">
        <span className="pan-kunciakun">
          {kode && <b className="mono">{kode}</b>}
          <span className="small">{kode ? t.masuk : t.belum}</span>
        </span>
        <span className="acts">
          {kode && (
            <button
              type="button"
              className="btn btn--small"
              disabled={sibuk}
              onClick={() => void kirim("account-unlock")}
            >
              {t.buka}
            </button>
          )}
          <button
            type="button"
            className="btn btn--small"
            disabled={sibuk}
            onClick={() => (kode ? setTanya(true) : void kirim("account-reset"))}
          >
            {kode ? t.ganti : t.buat}
          </button>
        </span>
      </div>
      {tanya && (
        <Confirm
          lang={lang}
          danger
          title={t.tanyaT}
          body={t.tanyaD}
          no={t.batal}
          yes={t.ganti}
          busy={sibuk}
          onNo={() => setTanya(false)}
          onYes={() => void kirim("account-reset")}
        />
      )}
      {baru && (
        <Dialog
          open
          onClose={() => setBaru(null)}
          title={t.baruT}
          sub={t.baruD}
          lang={lang}
          actions={
            <button type="button" className="btn btn--primary" onClick={() => setBaru(null)}>
              {t.tutup}
            </button>
          }
        >
          <KodeBesar lang={lang} nim={nim} kode={baru} />
        </Dialog>
      )}
    </>
  );
}
