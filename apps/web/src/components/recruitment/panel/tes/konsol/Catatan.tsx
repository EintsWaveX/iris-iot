/** Notes on a seat: mine, which saves itself, and what the other proctors wrote. */
import type { Lang } from "../../../../../lib/kelas";
import type { ConsoleSeat, ConsoleView } from "../../../../../lib/recruitment/room-api";
import Field from "../../../../v2/Field";
import type { Simpan } from "../../caas/useSimpan";
import { RG } from "../ruang/ruangStrings";
import { pukul } from "./bantu";
import { KO } from "./konsolStrings";

export default function Catatan({
  lang,
  v,
  s,
  catatan,
}: {
  lang: Lang;
  v: ConsoleView;
  s: ConsoleSeat;
  catatan: Simpan;
}) {
  const d = RG[lang].con.drawer,
    k = KO[lang].lembar,
    lain = v.notes.filter((n) => n.candidateId === s.candidateId && !n.mine);
  return (
    <>
      <section>
        <Field label={k.catatanKu} hint={`${d.notePh}. ${k.simpanSendiri}`}>
          <textarea
            rows={5}
            maxLength={1000}
            value={catatan.teks}
            onChange={(e) => catatan.set(e.target.value)}
            onBlur={() => void catatan.simpan()}
          />
        </Field>
        <p className="small" role="status">
          {catatan.kotor ? k.belum : catatan.teks ? k.tersimpan : ""}
        </p>
      </section>
      <section>
        <h5>{d.notes}</h5>
        {lain.length === 0 ? (
          <p className="small">{k.sepi}</p>
        ) : (
          <ul className="pan-baris">
            {lain.map((n) => (
              <li key={n.authorNim}>
                <span>
                  {n.text}
                  <small>
                    {n.authorNama} · {pukul(n.at)}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
