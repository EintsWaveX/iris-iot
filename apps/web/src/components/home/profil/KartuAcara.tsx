/** One edition's card: cover photo, date, title, place and photo count. Shared by the event coverflows and the Prestasi grid. */
import { tanggalPanjang } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { sampulAcara, teksDi, type Acara } from "../../../lib/profil";
import { Gambar } from "./parts";
import { P } from "./profilStrings";

export default function KartuAcara({
  lang,
  a,
  onOpen,
}: {
  lang: Lang;
  a: Acara;
  onOpen: () => void;
}) {
  const t = P[lang];
  const sampul = sampulAcara(a);
  const judul = teksDi(a.judul, lang);
  return (
    <button type="button" className="pl-ev sweep-hover" onClick={onOpen}>
      <span className="pl-ev__photo">
        {sampul && <Gambar foto={sampul} alt={judul} sizes="(max-width: 640px) 80vw, 400px" />}
      </span>
      <span className="pl-ev__body">
        <span className="hint mono">{tanggalPanjang(a.tanggal, lang)}</span>
        <b>{judul}</b>
        <span className="hint">
          {teksDi(a.tempat, lang)} · {t.nFoto(a.foto.length)}
        </span>
      </span>
    </button>
  );
}
