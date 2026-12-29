/** The part Wawancara of the panel: one's own shifts, every shift with its examiners, the scores, and the questions. */
import type { Lang } from "../../../../../lib/kelas";
import { useIvCrew, useIvMine } from "../../../../../lib/recruitment/iv-client";
import { kurang } from "../../../../../lib/recruitment/iv-jadwal";
import { alamatCutting, bukaBagian } from "../../../../../lib/recruitment/panel-tab";
import type { RecRights } from "../../../../../lib/recruitment/types";
import { useUrlState, useUrlText } from "../../../../../lib/recruitment/url-state";
import StateView from "../../../../v2/StateView";
import Tabs from "../../../../v2/Tabs";
import { REC } from "../../../recruitmentStrings";
import { wib } from "../../jadwal/bantu";
import { KS } from "../../kandidat/kandidatStrings";
import { useLembarTerbuka } from "./alamat";
import Aturan from "./aturan/Aturan";
import { useForm } from "./form";
import { FK } from "./formKata";
import Jadwal from "./Jadwal";
import Lembar from "./lembar/Lembar";
import { LB } from "./lembar/lembarKata";
import Nilai from "./nilai/Nilai";
import Slotku from "./Slotku";
import Tanya from "./tanya/Tanya";
import { WV } from "./wawancaraStrings";

const IV = "wawancara";
const BAGIAN = ["mine", "jadwal", "nilai", "template", "aturan"] as const;
type Bagian = (typeof BAGIAN)[number];

export default function Wawancara({
  lang,
  rights,
  panitia,
  hariIni,
  qrShift,
}: {
  lang: Lang;
  rights: RecRights | null;
  panitia: boolean;
  hariIni: string;
  /** Outside PJ of a shift: may open its QR screen without the attendance right */ qrShift: boolean;
}) {
  const w = WV[lang];
  const [diminta, setBagian] = useUrlState<Bagian | "">("iv", "", ["", ...BAGIAN]);
  const mine = useIvMine(IV),
    crew = useIvCrew(IV, panitia);
  const [terbuka, buka] = useLembarTerbuka();
  const [rinci, setRinci] = useUrlText("rinci");
  const lengkap = rights?.plotting === true;
  const ada = BAGIAN.filter((b) =>
    b === "jadwal" ? panitia : b === "template" || b === "aturan" ? rights?.bank === true : true,
  );
  // Without a shift of one's own: the schedule while interviews are still to come, their scores after.
  const tanpa = mine.data?.slots.length === 0,
    akhir = crew.data?.slots.at(-1);
  const awal: Bagian =
    !tanpa || !panitia
      ? "mine"
      : akhir && wib(akhir.startsAt).tanggal < hariIni && lengkap
        ? "nilai"
        : "jadwal";
  const bagian = ada.find((b) => b === diminta) ?? awal;
  const belum = crew.data?.slots
    .filter((s) => wib(s.startsAt).tanggal >= hariIni)
    .reduce(
      (n, s) => n + s.booths.filter((b) => kurang(b.pair, crew.data!.template.per)).length,
      0,
    );
  const poll = bagian === "jadwal" ? crew : mine;
  if (terbuka) {
    // The way back leads to where the sheet was opened: this part's own tabs, or the Cutting that sent them here.
    const dari = terbuka.dari && alamatCutting(terbuka.dari);
    return (
      <div className="v2">
        <Lembar
          key={`${terbuka.id}-${terbuka.lihat}`}
          lang={lang}
          buka={terbuka}
          langkah={(langkah) => buka({ langkah })}
          slots={mine.data?.slots ?? []}
          kembali={dari ? KS[lang].backTo(REC[lang].nav[dari.sub ?? dari.tab]) : LB[lang].kembali}
          tutup={() =>
            dari
              ? bukaBagian(dari.tab, dari.sub, {
                  lembar: null,
                  langkah: null,
                  lihat: null,
                  dari: null,
                })
              : buka(null)
          }
          bolehkan={() => buka({ lihat: false, langkah: terbuka.langkah })}
        />
      </div>
    );
  }
  const menunggu = (bagian === "mine" || bagian === "jadwal") && !poll.data;
  return (
    <div className="v2">
      <div className="pan-plot">
        <Tabs
          label={REC[lang].nav.wawancara}
          value={bagian}
          onChange={(k) => {
            setRinci("");
            setBagian(k as Bagian);
          }}
          tabs={ada.map((k) => ({
            id: k,
            label: k === "nilai" && !lengkap ? w.bagian.lembarku : w.bagian[k],
            ...(k === "jadwal" && belum && { n: belum, tone: "warn" as const }),
          }))}
        />
        {menunggu ? (
          <div className="pan-kosong">
            {poll.errors < 2 ? (
              <StateView kind="loading" title={w.muat} />
            ) : (
              <StateView
                kind="error"
                title={w.gagalMuat}
                body={w.gagalMuatIsi}
                action={
                  <button type="button" className="btn" onClick={poll.refresh}>
                    {w.cobaLagi}
                  </button>
                }
              />
            )}
          </div>
        ) : bagian === "mine" ? (
          <Slotku
            lang={lang}
            stage={IV}
            data={mine.data!}
            hariIni={hariIni}
            qr={rights?.attendance === true}
            qrShift={qrShift}
            buka={(id) => buka({ id })}
            refresh={mine.refresh}
          />
        ) : bagian === "jadwal" ? (
          <Jadwal
            lang={lang}
            stage={IV}
            data={crew.data!}
            can={rights?.plotPengawas === true}
            hariIni={hariIni}
            refresh={crew.refresh}
            ubah={(f) => crew.ubah((d) => d && f(d))}
          />
        ) : bagian === "nilai" ? (
          <Nilai
            lang={lang}
            rinci={rinci}
            bukaRinci={setRinci}
            bukaLembar={(id, lihat) => buka({ id, lihat })}
          />
        ) : (
          <FormWawancara lang={lang} bagian={bagian} />
        )}
      </div>
    </div>
  );
}

/** The questions and the rules read the same setting. */
function FormWawancara({ lang, bagian }: { lang: Lang; bagian: "template" | "aturan" }) {
  const form = useForm("wawancara"),
    t = FK[lang];
  if (!form.t)
    return (
      <div className="pan-kosong">
        {form.gagal ? (
          <StateView kind="error" title={t.gagalMuat} body={t.gagalMuatIsi} />
        ) : (
          <StateView kind="loading" title={t.muat} />
        )}
      </div>
    );
  return bagian === "template" ? (
    <Tanya lang={lang} form={form} />
  ) : (
    <Aturan lang={lang} form={form} />
  );
}
