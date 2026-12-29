/** The part Mengajar (Tes Teaching) of the panel: one's own sessions, and every session with its examiners, code variants and arrivals. */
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
import { useLembarTerbuka } from "../wawancara/alamat";
import Jadwal from "../wawancara/Jadwal";
import Slotku from "../wawancara/Slotku";
import { WV } from "../wawancara/wawancaraStrings";
import { useForm } from "../wawancara/form";
import { FK } from "../wawancara/formKata";
import Aturan from "./atur/Aturan";
import Tanya from "./atur/Tanya";
import Lembar from "./lembar/Lembar";
import { LK } from "./lembar/lembarKata";
import { MG } from "./mengajarStrings";
import Rekap from "./Rekap";

const M = "mengajar";
const BAGIAN = ["mine", "jadwal", "rekap", "template", "aturan"] as const;
type Bagian = (typeof BAGIAN)[number];

export default function Mengajar({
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
  /** PJ Shift of a session: may open its QR screen without the attendance right */ qrShift: boolean;
}) {
  const t = MG[lang],
    w = WV[lang];
  const [diminta, setBagian] = useUrlState<Bagian | "">("iv", "", ["", ...BAGIAN]);
  const mine = useIvMine(M),
    crew = useIvCrew(M, panitia);
  const [terbuka, buka] = useLembarTerbuka();
  const [rinci, setRinci] = useUrlText("rinci"),
    lengkap = rights?.plotting === true;
  const ada = BAGIAN.filter((b) =>
    b === "jadwal"
      ? panitia
      : b === "rekap"
        ? lengkap
        : b === "template" || b === "aturan"
          ? rights?.bank === true
          : true,
  );
  // Without a session of one's own: the schedule while there is teaching to come, the recap after.
  const akhir = crew.data?.slots.at(-1),
    lewat = !!akhir && wib(akhir.startsAt).tanggal < hariIni;
  const awal: Bagian =
      mine.data?.slots.length !== 0 || !panitia ? "mine" : lewat && lengkap ? "rekap" : "jadwal",
    bagian = ada.find((b) => b === diminta) ?? awal;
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
          hariIni={hariIni}
          geser={rights?.plotting === true}
          langkah={(langkah) => buka({ langkah })}
          kembali={dari ? KS[lang].backTo(REC[lang].nav[dari.sub ?? dari.tab]) : LK[lang].kembali}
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
  return (
    <div className="v2">
      <div className="pan-plot">
        <Tabs
          label={REC[lang].nav.mengajar}
          value={bagian}
          onChange={(k) => {
            setRinci("");
            setBagian(k as Bagian);
          }}
          tabs={ada.map((k) => ({
            id: k,
            label: t.bagian[k],
            ...(k === "jadwal" && belum && { n: belum, tone: "warn" as const }),
          }))}
        />
        {bagian === "rekap" ? (
          <Rekap
            lang={lang}
            rinci={rinci}
            bukaRinci={setRinci}
            bukaLembar={(id) => buka({ id, lihat: true })}
          />
        ) : bagian === "template" || bagian === "aturan" ? (
          <FormMengajar lang={lang} bagian={bagian} />
        ) : !poll.data ? (
          <div className="pan-kosong">
            {poll.errors < 2 ? (
              <StateView kind="loading" title={t.muat} />
            ) : (
              <StateView
                kind="error"
                title={t.gagalMuat}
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
            stage={M}
            data={mine.data!}
            hariIni={hariIni}
            qr={rights?.attendance === true}
            qrShift={qrShift}
            buka={(id) => buka({ id })}
            refresh={mine.refresh}
          />
        ) : (
          <Jadwal
            lang={lang}
            stage={M}
            data={crew.data!}
            can={rights?.plotPengawas === true}
            hadir={rights?.attendance === true}
            geser={rights?.plotting === true}
            hariIni={hariIni}
            refresh={crew.refresh}
            ubah={(f) => crew.ubah((d) => d && f(d))}
          />
        )}
      </div>
    </div>
  );
}

/** The questions and the rules read the same setting. */
function FormMengajar({ lang, bagian }: { lang: Lang; bagian: "template" | "aturan" }) {
  const form = useForm(M),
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
