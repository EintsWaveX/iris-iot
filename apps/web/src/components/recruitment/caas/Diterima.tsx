/** An accepted CaAs who opened the last envelope: their code, another one proposed, and the way in once their account exists. */
import { CheckCircleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import type { Lang } from "../../../lib/kelas";
import { href } from "../../../lib/app";
import { isFail, recPost } from "../../../lib/recruitment/client";
import { tanggalWib } from "../../../lib/recruitment/gates";
import type { PnAkhir } from "../../../lib/recruitment/terima-api";
import Dialog from "../../v2/Dialog";
import Field from "../../v2/Field";
import { tgl } from "../waktu";
import { CAAS } from "./caasStrings";

export default function Diterima({
  lang,
  nama,
  akhir,
  onBerubah,
}: {
  lang: Lang;
  nama: string;
  akhir: PnAkhir;
  onBerubah(): void;
}) {
  const t = CAAS[lang].terima;
  const [usul, setUsul] = useState(false);
  const s = akhir.sampai && tanggalWib(new Date(akhir.sampai));
  return (
    <section className="card rk-kini rk-terima" aria-labelledby="kini-h" aria-live="polite">
      <span className="rk-kini__ik" aria-hidden="true">
        <CheckCircleIcon />
      </span>
      <div>
        <h2 id="kini-h">{t.judul(nama.split(" ")[0])}</h2>
        <p>{t.isi}</p>
        <p className="small">{akhir.aktif ? t.aktif : t.nanti}</p>
      </div>
      <dl className="rk-terima__kode">
        <dt>{t.kode}</dt>
        <dd>{akhir.kode}</dd>
      </dl>
      <div className="rk-terima__kaki">
        <p className="small">
          {akhir.usul
            ? t.tunggu(akhir.usul)
            : akhir.ditolak
              ? t.tetap(akhir.kode)
              : s
                ? t.bisa(`${tgl(s.tanggal, lang)}, ${s.jam} WIB`)
                : t.guna}
        </p>
        {s && (
          <button type="button" className="btn" onClick={() => setUsul(true)}>
            {t.usul}
          </button>
        )}
        {akhir.aktif && (
          <a className="btn btn--primary" href={href(lang, "/login?ulang=1")}>
            {t.masuk}
          </a>
        )}
      </div>
      {usul && <Usul lang={lang} onClose={() => setUsul(false)} onBerubah={onBerubah} />}
    </section>
  );
}

function Usul({ lang, onClose, onBerubah }: { lang: Lang; onClose(): void; onBerubah(): void }) {
  const t = CAAS[lang].terima;
  const [kode, setKode] = useState("");
  const [galat, setGalat] = useState("");
  const [busy, setBusy] = useState(false);
  async function kirim() {
    setBusy(true);
    const r = await recPost<{ ok: true }>("code-propose", { kode });
    setBusy(false);
    if (isFail(r)) {
      if (r.kode === "usul_ditutup") onBerubah();
      return setGalat(
        r.kode === "kode_bermasalah"
          ? t.salah[r.masalah as keyof typeof t.salah]
          : r.kode === "usul_ditutup"
            ? t.ditutup
            : t.gagal,
      );
    }
    window.Toast?.show(t.terkirim(kode), "ok");
    onBerubah();
    onClose();
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={t.usul}
      sub={t.sub}
      lang={lang}
      actions={
        <>
          <button type="button" className="btn dlg__left" onClick={onClose}>
            {t.batal}
          </button>
          <button
            type="submit"
            form="usul-kode"
            className="btn btn--primary"
            disabled={busy}
            aria-busy={busy || undefined}
          >
            {t.kirim}
          </button>
        </>
      }
    >
      <form
        id="usul-kode"
        className="rk-terima__form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void kirim();
        }}
      >
        <Field label={t.label} error={galat}>
          <input
            maxLength={3}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={kode}
            onChange={(e) => {
              setKode(e.target.value.toUpperCase());
              setGalat("");
            }}
          />
        </Field>
      </form>
    </Dialog>
  );
}
