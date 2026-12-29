/** The rules of the interview: every number, limit and list behind the sheet, each with what holds now and a dialog of its own. */
import { useRef, useState, type ReactNode } from "react";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, WarningIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/kelas";
import { isFail, recPost } from "../../../../../../lib/recruitment/client";
import {
  idBaru,
  IV_DEFAULT,
  PARAMS_MAX,
  type Bi,
  type IvParam,
  type IvTemplate,
} from "../../../../../../lib/recruitment/interview";
import Confirm from "../../../../../v2/Confirm";
import Stepper from "../../../../../v2/Stepper";
import { bilang } from "../../../jadwal/bantu";
import { bi } from "../../ivStrings";
import { TP } from "../../templateStrings";
import DwiBahasa, { tukar } from "../DwiBahasa";
import { ubahForm, type Form } from "../form";
import { FK } from "../formKata";
import AturDialog from "./AturDialog";
import ParameterDialog from "./ParameterDialog";

const DAFTAR = ["siap", "tugasLuar", "tugasDalam", "baChips"] as const;
type Daftar = (typeof DAFTAR)[number];
type Buka =
  "batas" | "waktu" | "telat" | "flag" | "catatan" | "video" | "bawaan" | "baru" | Daftar | IvParam;
const jam = (n: number) => `${String(n).padStart(2, "0")}.00`;

export default function Aturan({ lang, form }: { lang: Lang; form: Form }) {
  const f = form.t!,
    { bisa, segar } = form,
    t = FK[lang],
    a = t.atur,
    p = TP[lang];
  const [buka, setBuka] = useState<Buka | null>(null),
    [sibuk, setSibuk] = useState(false);
  const antre = useRef(Promise.resolve());
  const tutup = () => setBuka(null),
    bersama = { lang, t: f, segar, tutup };
  const bobot = f.params.reduce((n, x) => n + x.weight, 0),
    nama = (k: string) => bi(f.params.find((x) => x.key === k)!.label, lang);
  const judul: Record<Daftar, [string, string]> = {
    siap: [a.siap, a.siapIsi],
    tugasLuar: [a.luar, a.tugasIsi],
    tugasDalam: [a.dalam, a.tugasIsi],
    baChips: [a.ba, a.baIsi],
  };

  const baris = (k: Buka & string, nama: string, isi: string) => (
    <li key={k}>
      <span>
        <b>{nama}</b>
        <small className="small">{isi}</small>
      </span>
      {bisa && (
        <button
          type="button"
          className="btn btn--small"
          aria-label={`${t.ubah}: ${nama}`}
          onClick={() => setBuka(k)}
        >
          {t.ubah}
        </button>
      )}
    </li>
  );
  const angka = (
    n: { name: string; hint: string },
    nilai: number,
    min: number,
    max: number,
    ubah: (n: number) => void,
    x: { step?: number; fmt?(n: number): string } = {},
  ) => (
    <div className="ed__row" role="group" aria-label={n.name}>
      <span>
        <b>{n.name}</b>
        <span className="small">{n.hint}</span>
      </span>
      <Stepper
        lang={lang}
        value={nilai}
        min={min}
        max={max}
        {...x}
        onChange={(v) => ubah(Math.min(max, Math.max(min, v)))}
      />
    </div>
  );
  const saklar = (
    n: { name: string; hint?: string },
    on: boolean,
    ubah: (on: boolean) => void,
  ): ReactNode => (
    <label className="switch">
      <input type="checkbox" role="switch" checked={on} onChange={(e) => ubah(e.target.checked)} />
      <span>
        {n.name}
        {n.hint && <small>{n.hint}</small>}
      </span>
    </label>
  );
  const geser = (key: string, arah: -1 | 1) => {
    antre.current = antre.current.then(async () => {
      const r = await ubahForm("wawancara", (k) => {
        const i = k.params.findIndex((x) => x.key === key),
          j = i + arah;
        return i < 0 || !k.params[j] ? null : { ...k, params: tukar(k.params, i, j) };
      });
      if (r !== "ok") bilang(r === "basi" ? t.basi : t.gagal, "danger");
      segar();
    });
  };
  async function kembalikan() {
    setSibuk(true);
    const r = await recPost<{ ok: true }>("setting-reset", { key: "wawancara" });
    setSibuk(false);
    if (isFail(r)) return bilang(t.gagal, "danger");
    tutup();
    segar();
    bilang(a.bawaanJadi);
  }

  return (
    <div className="pan-atr">
      {form.disesuaikan && f.rev < IV_DEFAULT.wawancara.rev && (
        <div className="pan-catat">
          <WarningIcon aria-hidden="true" />
          <span>{a.lama}</span>
        </div>
      )}
      <div className="pan-atr__dua">
        <section className="card">
          <div className="card__head">
            <h3>{a.parameter}</h3>
            {bisa && f.params.length < PARAMS_MAX && (
              <button type="button" className="btn btn--small" onClick={() => setBuka("baru")}>
                <PlusIcon aria-hidden="true" />
                {a.parTambah}
              </button>
            )}
          </div>
          <p className="small">{a.parameterIsi}</p>
          <ul className="pan-baris pan-atr__par">
            {f.params.map((x, i) => (
              <li key={x.key}>
                <span>
                  <b>{bi(x.label, lang)}</b>
                  <small className="small">
                    {[
                      `${Math.round((100 * x.weight) / bobot)}%`,
                      x.ind.map((y) => bi(y, lang)).join(", "),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
                {bisa && (
                  <span className="acts">
                    <button
                      type="button"
                      className="icon-btn icon-btn--sm"
                      aria-label={`${t.naik}: ${bi(x.label, lang)}`}
                      disabled={i === 0}
                      onClick={() => geser(x.key, -1)}
                    >
                      <ArrowUpIcon aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--sm"
                      aria-label={`${t.turun}: ${bi(x.label, lang)}`}
                      disabled={i === f.params.length - 1}
                      onClick={() => geser(x.key, 1)}
                    >
                      <ArrowDownIcon aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="btn btn--small"
                      aria-label={`${t.ubah}: ${bi(x.label, lang)}`}
                      onClick={() => setBuka(x)}
                    >
                      {t.ubah}
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
        <div className="pan-atr__kol">
          <section className="card">
            <div className="card__head">
              <h3>{a.aturan}</h3>
            </div>
            <ul className="pan-baris">
              {baris("batas", a.batas, a.batasIsi(f.cut[0], f.cut[1], f.wide))}
              {baris("waktu", a.waktu, a.waktuIsi(f.minutes, f.maxMinutes))}
              {baris(
                "telat",
                a.telat,
                a.telatIsi(f.late, f.excuse, f.makeupDays, jam(f.makeupHour)),
              )}
              {baris(
                "flag",
                a.flag,
                f.flag ? a.flagIsi(f.flag.keys.map(nama).join(", "), f.flag.max) : a.flagMati,
              )}
              {baris(
                "catatan",
                a.catatan,
                a.catatanIsi(f.tags?.red.length ?? 0, f.tags?.plus.length ?? 0),
              )}
            </ul>
          </section>
          <section className="card">
            <div className="card__head">
              <h3>{a.daftar}</h3>
            </div>
            <ul className="pan-baris">
              {DAFTAR.map((k) => baris(k, judul[k][0], t.berapa(f[k].length)))}
              {baris("video", a.video, f.video === null ? a.videoTidak : a.videoAda(f.video))}
            </ul>
          </section>
        </div>
      </div>
      {bisa && form.disesuaikan && (
        <button type="button" className="btn pan-atr__bawaan" onClick={() => setBuka("bawaan")}>
          {a.bawaan}
        </button>
      )}

      {buka === "batas" && (
        <AturDialog
          {...bersama}
          judul={a.batas}
          sub={p.limits.hint}
          kunci={["cut", "wide", "hideLevels", "floor"]}
        >
          {(x, ubah) => (
            <div className="pan-angka">
              {angka(p.cutLolos, x.cut[0], x.cut[1], 100, (n) => ubah({ cut: [n, x.cut[1]] }))}
              {angka(p.cutRagu, x.cut[1], 0, x.cut[0], (n) => ubah({ cut: [x.cut[0], n] }))}
              {angka(p.wide, x.wide, 1, 100, (wide) => ubah({ wide }))}
              {saklar(p.hide, x.hideLevels, (hideLevels) => ubah({ hideLevels }))}
              {saklar(p.wb.floor, x.floor === "zero", (on) => ubah({ floor: on ? "zero" : "min" }))}
            </div>
          )}
        </AturDialog>
      )}
      {buka === "waktu" && (
        <AturDialog {...bersama} judul={a.waktu} kunci={["minutes", "maxMinutes"]}>
          {(x, ubah) => (
            <div className="pan-angka">
              {angka(
                p.minutes,
                x.minutes,
                5,
                600,
                (minutes) => ubah({ minutes, maxMinutes: Math.max(minutes, x.maxMinutes) }),
                { step: 5 },
              )}
              {angka(
                p.maxMinutes,
                x.maxMinutes,
                x.minutes,
                600,
                (maxMinutes) => ubah({ maxMinutes }),
                { step: 5 },
              )}
            </div>
          )}
        </AturDialog>
      )}
      {buka === "telat" && (
        <AturDialog
          {...bersama}
          judul={a.telat}
          sub={p.rules.hint}
          kunci={["late", "excuse", "makeupDays", "makeupHour"]}
        >
          {(x, ubah) => (
            <div className="pan-angka">
              {angka(p.late, x.late, 0, 120, (late) => ubah({ late }))}
              {angka(p.excuse, x.excuse, 0, 1440, (excuse) => ubah({ excuse }), { step: 5 })}
              {angka(p.makeupDays, x.makeupDays, 0, 14, (makeupDays) => ubah({ makeupDays }))}
              {angka(p.makeupHour, x.makeupHour, 0, 23, (makeupHour) => ubah({ makeupHour }), {
                fmt: jam,
              })}
            </div>
          )}
        </AturDialog>
      )}
      {buka === "flag" && (
        <AturDialog
          {...bersama}
          judul={a.flag}
          sub={p.wb.flag.hint}
          kunci={["flag"]}
          salah={a.flagKosong}
        >
          {({ flag }, ubah) => (
            <div className="pan-angka">
              {saklar({ name: p.wb.flag.on }, !!flag, (on) =>
                ubah({
                  flag: on ? { keys: f.params.slice(0, 2).map((x) => x.key), max: 2 } : null,
                }),
              )}
              {flag && (
                <>
                  <fieldset className="pan-atr__pilih">
                    <legend>{p.wb.flag.keys}</legend>
                    {f.params.map((x) => (
                      <label key={x.key}>
                        <input
                          type="checkbox"
                          checked={flag.keys.includes(x.key)}
                          onChange={(e) =>
                            ubah({
                              flag: {
                                ...flag,
                                keys: f.params
                                  .map((y) => y.key)
                                  .filter((k) =>
                                    k === x.key ? e.target.checked : flag.keys.includes(k),
                                  ),
                              },
                            })
                          }
                        />
                        {bi(x.label, lang)}
                      </label>
                    ))}
                  </fieldset>
                  {angka({ name: p.wb.flag.max, hint: "" }, flag.max, 0, 9, (max) =>
                    ubah({ flag: { ...flag, max } }),
                  )}
                </>
              )}
            </div>
          )}
        </AturDialog>
      )}
      {buka === "catatan" && (
        <AturDialog {...bersama} judul={a.catatan} sub={p.wb.tags.hint} lebar kunci={["tags"]}>
          {(x, ubah) => {
            const g = x.tags ?? { ...IV_DEFAULT.wawancara.tags!, red: [], plus: [] },
              ada = [...g.red, ...g.plus].map((y) => y.key);
            return (
              <div className="pan-atur">
                {(["red", "plus"] as const).map((k) => (
                  <div key={k} className="fld">
                    <span>{p.wb.tags[k]}</span>
                    <DwiBahasa
                      lang={lang}
                      nama={p.wb.tags[k]}
                      nilai={g[k]}
                      ubah={(n) => ubah({ tags: { ...g, [k]: n } })}
                      baru={() => ({ key: idBaru("t", ada), label: { id: "", en: "" } })}
                      tambah={a.tambah}
                      panjang={80}
                    />
                  </div>
                ))}
                <div className="pan-angka">
                  {angka(p.wb.many, g.many, 1, 20, (many) => ubah({ tags: { ...g, many } }))}
                  {angka(p.wb.jago, g.jago, 1, 20, (jago) => ubah({ tags: { ...g, jago } }))}
                </div>
              </div>
            );
          }}
        </AturDialog>
      )}
      {DAFTAR.map(
        (k) =>
          buka === k && (
            <AturDialog
              key={k}
              {...bersama}
              judul={judul[k][0]}
              sub={judul[k][1]}
              lebar
              kunci={[k]}
            >
              {(x: Pick<IvTemplate, Daftar>, ubah) => (
                <DwiBahasa<Bi>
                  lang={lang}
                  nama={judul[k][0]}
                  nilai={x[k]}
                  ubah={(n) => ubah({ [k]: n })}
                  baru={() => ({ id: "", en: "" })}
                  tambah={a.tambah}
                />
              )}
            </AturDialog>
          ),
      )}
      {buka === "video" && (
        <AturDialog {...bersama} judul={a.video} kunci={["video"]}>
          {({ video }, ubah) => (
            <div className="pan-angka">
              {saklar({ name: a.videoMinta }, video !== null, (on) =>
                ubah({ video: on ? IV_DEFAULT.wawancara.video : null }),
              )}
              {video !== null &&
                angka(
                  { name: a.videoMenit, hint: a.videoMenitIsi },
                  video,
                  0,
                  1440,
                  (n) => ubah({ video: n }),
                  { step: 15 },
                )}
            </div>
          )}
        </AturDialog>
      )}
      {(buka === "baru" || (buka && typeof buka === "object")) && (
        <ParameterDialog
          lang={lang}
          t={f}
          param={buka === "baru" ? null : buka}
          segar={segar}
          tutup={tutup}
        />
      )}
      {buka === "bawaan" && (
        <Confirm
          lang={lang}
          danger
          busy={sibuk}
          title={a.bawaanTanya}
          body={a.bawaanIsi}
          no={t.batal}
          yes={a.bawaanYa}
          onNo={tutup}
          onYes={() => void kembalikan()}
        />
      )}
    </div>
  );
}
