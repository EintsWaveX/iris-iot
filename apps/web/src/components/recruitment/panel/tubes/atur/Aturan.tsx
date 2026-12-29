/** The rules of Tubes: every number and text behind the sheet, the recap and the evening, each saved by itself. */
import { useRef, useState } from "react";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/kelas";
import { isFail, recPost } from "../../../../../lib/recruitment/client";
import {
  KRITERIA_MAX,
  RENCANA_MAX,
  type AturTubes,
} from "../../../../../lib/recruitment/tubes-nilai";
import Confirm from "../../../../v2/Confirm";
import Stepper from "../../../../v2/Stepper";
import { bi } from "../../iv/ivStrings";
import DwiBahasa, { tukar } from "../../iv/wawancara/DwiBahasa";
import { FK } from "../../iv/wawancara/formKata";
import { bilang } from "../../jadwal/bantu";
import { LT } from "../lembar/lembarKata";
import { AT } from "./aturKata";
import BagianDialog, { Angka, ubahTubes, type Atur } from "./BagianDialog";
import { KriteriaDialog, RubrikDialog } from "./Rubrik";
import Tingkat from "./Tingkat";

const RUBRIK = ["pemahaman", "pengerjaan", "bonus"] as const;
type Buka =
  | "bobot"
  | "tingkat"
  | "tingkatBonus"
  | "penguji"
  | "waktu"
  | "rencana"
  | "ambil"
  | "ukuran"
  | "bawaan"
  | "baru"
  | (typeof RUBRIK)[number]
  | AturTubes["kriteria"][number];

export default function Aturan({ lang, d, segar }: { lang: Lang; d: Atur; segar(): void }) {
  const t = AT[lang],
    f = FK[lang],
    { nilai: a, tim, bisa } = d,
    [buka, setBuka] = useState<Buka | null>(null),
    [sibuk, setSibuk] = useState(false);
  const antre = useRef(Promise.resolve()),
    tutup = () => setBuka(null);
  const dasar = { lang, segar, tutup },
    hal = { ...dasar, kunci: "tubesNilai" as const, kini: a };
  const baris = (k: Buka & string, nama: string, isi: string, boleh = bisa) => (
    <li key={k}>
      <span>
        <b>{nama}</b>
        <small className="small">{isi}</small>
      </span>
      {boleh && (
        <button
          type="button"
          className="btn btn--small"
          aria-label={`${f.ubah}: ${nama}`}
          onClick={() => setBuka(k)}
        >
          {f.ubah}
        </button>
      )}
    </li>
  );
  /** Quick presses wait for each other. */
  const geser = (key: string, arah: -1 | 1) => {
    antre.current = antre.current.then(async () => {
      const r = await ubahTubes("tubesNilai", (k) => {
        const i = k.kriteria.findIndex((x) => x.key === key);
        return i < 0 || !k.kriteria[i + arah]
          ? null
          : { ...k, kriteria: tukar(k.kriteria, i, i + arah) };
      });
      if (r !== "ok") bilang(r === "basi" ? f.basi : f.gagal, "danger");
      segar();
    });
  };
  async function kembalikan() {
    setSibuk(true);
    const r = await recPost<{ ok: true }>("setting-reset", { key: "tubesNilai" });
    setSibuk(false);
    if (isFail(r)) return bilang(f.gagal, "danger");
    tutup();
    segar();
    bilang(f.atur.bawaanJadi);
  }
  const { p, k, s, b } = a.bobot;
  return (
    <div className="pan-atr">
      <p className="small">{t.mulai}</p>
      <div className="pan-atr__dua">
        <div className="pan-atr__kol">
          <section className="card">
            <div className="card__head">
              <h3>{t.kriteria}</h3>
              {bisa && a.kriteria.length < KRITERIA_MAX && (
                <button type="button" className="btn btn--small" onClick={() => setBuka("baru")}>
                  <PlusIcon aria-hidden="true" />
                  {t.kritTambah}
                </button>
              )}
            </div>
            <p className="small">{t.kriteriaIsi}</p>
            <ul className="pan-baris pan-atr__par">
              {a.kriteria.map((x, i) => {
                const nama = bi(x.label, lang);
                return (
                  <li key={x.key}>
                    <span>
                      <b>{nama}</b>
                      <small className="small">{bi(x.ciri.at(-1)!, lang)}</small>
                    </span>
                    {bisa && (
                      <span className="acts">
                        <button
                          type="button"
                          className="icon-btn icon-btn--sm"
                          aria-label={`${f.naik}: ${nama}`}
                          disabled={i === 0}
                          onClick={() => geser(x.key, -1)}
                        >
                          <ArrowUpIcon aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn--sm"
                          aria-label={`${f.turun}: ${nama}`}
                          disabled={i === a.kriteria.length - 1}
                          onClick={() => geser(x.key, 1)}
                        >
                          <ArrowDownIcon aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="btn btn--small"
                          aria-label={`${f.ubah}: ${nama}`}
                          onClick={() => setBuka(x)}
                        >
                          {f.ubah}
                        </button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="card">
            <div className="card__head">
              <h3>{t.rubrik}</h3>
            </div>
            <p className="small">{t.rubrikIsi}</p>
            <ul className="pan-baris">
              {RUBRIK.map((x) => baris(x, t[x], t.tiap(a.rubrik[x].length)))}
            </ul>
          </section>
        </div>
        <div className="pan-atr__kol">
          <section className="card">
            <div className="card__head">
              <h3>{t.nilai}</h3>
            </div>
            <ul className="pan-baris">
              {baris("bobot", t.bobot, t.bobotIsi(p, k, s, b))}
              {baris("tingkat", t.tingkat, a.tingkat.join(", "))}
              {baris("tingkatBonus", t.tingkatBonus, a.tingkatBonus.join(", "))}
              {baris("penguji", t.penguji, t.pengujiIsi(a.penguji, a.selisih))}
            </ul>
          </section>
          <section className="card">
            <div className="card__head">
              <h3>{t.giliran}</h3>
            </div>
            <ul className="pan-baris">
              {baris("waktu", t.waktu, t.waktuIsi(a.minutes, a.henti, a.jeda))}
              {baris(
                "rencana",
                t.rencana,
                t.rencanaIsi(a.rencana.reduce((n, x) => n + x.menit, 0)),
              )}
              {baris("ambil", t.ambil, t.ambilIsi(a.ambil.a, a.ambil.b, a.ambil.c))}
              {baris("ukuran", t.ukuran, t.ukuranIsi(tim.teamMin, tim.teamMax), d.bisaTim)}
            </ul>
          </section>
        </div>
      </div>
      {bisa && d.disesuaikan && (
        <button type="button" className="btn pan-atr__bawaan" onClick={() => setBuka("bawaan")}>
          {f.atur.bawaan}
        </button>
      )}

      {buka === "bobot" && (
        <BagianDialog
          {...hal}
          judul={t.bobot}
          sub={t.bobotSub}
          ambil={(v) => v.bobot}
          awal={a.bobot}
          pasang={(v, bobot) => ({ ...v, bobot })}
          salah={(x) => {
            const n = x.p + x.k + x.s;
            return n === 100 ? undefined : t.bobotSalah(n);
          }}
        >
          {(x, ubah) => (
            <div className="pan-angka">
              {(
                [
                  ["p", t.pemahaman],
                  ["k", t.pengerjaan],
                  ["s", t.sistem],
                  ["b", t.bonus],
                ] as const
              ).map(([y, nama]) => (
                <Angka
                  key={y}
                  lang={lang}
                  nama={nama}
                  hint={t.bobotHint[y]}
                  nilai={x[y]}
                  min={0}
                  max={100}
                  step={5}
                  fmt={(n) => `${n}%`}
                  ubah={(n) => ubah({ [y]: n })}
                />
              ))}
            </div>
          )}
        </BagianDialog>
      )}
      {(buka === "tingkat" || buka === "tingkatBonus") && <Tingkat {...dasar} jenis={buka} a={a} />}
      {buka === "penguji" && (
        <BagianDialog
          {...hal}
          judul={t.penguji}
          ambil={(v) => [v.penguji, v.selisih]}
          awal={{ penguji: a.penguji, selisih: a.selisih }}
          pasang={(v, x) => ({ ...v, ...x })}
        >
          {(x, ubah) => (
            <div className="pan-angka">
              <Angka
                lang={lang}
                nama={t.pengujiN}
                hint={t.pengujiHint}
                nilai={x.penguji}
                min={1}
                max={4}
                ubah={(penguji) => ubah({ penguji })}
              />
              <Angka
                lang={lang}
                nama={t.selisih}
                hint={t.selisihHint}
                nilai={x.selisih}
                min={0}
                max={100}
                step={5}
                ubah={(selisih) => ubah({ selisih })}
              />
            </div>
          )}
        </BagianDialog>
      )}
      {buka === "waktu" && (
        <BagianDialog
          {...hal}
          judul={t.waktu}
          ambil={(v) => [v.minutes, v.henti, v.jeda]}
          awal={{ minutes: a.minutes, henti: a.henti, jeda: a.jeda }}
          pasang={(v, x) => ({ ...v, ...x })}
        >
          {(x, ubah) => (
            <div className="pan-angka">
              <Angka
                lang={lang}
                nama={t.lama}
                hint={t.lamaHint}
                nilai={x.minutes}
                min={5}
                max={240}
                step={5}
                ubah={(minutes) => ubah({ minutes, henti: Math.max(minutes, x.henti) })}
              />
              <Angka
                lang={lang}
                nama={t.henti}
                hint={t.hentiHint}
                nilai={x.henti}
                min={x.minutes}
                max={300}
                ubah={(henti) => ubah({ henti })}
              />
              <Angka
                lang={lang}
                nama={t.jeda}
                hint={t.jedaHint}
                nilai={x.jeda}
                min={0}
                max={120}
                ubah={(jeda) => ubah({ jeda })}
              />
            </div>
          )}
        </BagianDialog>
      )}
      {buka === "rencana" && (
        <BagianDialog
          {...hal}
          judul={t.rencana}
          sub={t.rencanaSub}
          lebar
          ambil={(v) => v.rencana}
          awal={{ rencana: a.rencana }}
          pasang={(v, x) => ({ ...v, ...x })}
        >
          {({ rencana }, ubah) => (
            <DwiBahasa
              lang={lang}
              nama={t.rencana}
              nilai={rencana}
              ubah={(n) => ubah({ rencana: n })}
              baru={() => ({ label: { id: "", en: "" }, menit: 5 })}
              tambah={t.rencanaTambah}
              panjang={80}
              maks={RENCANA_MAX}
              lain={(x, ganti) => (
                <span role="group" aria-label={t.rencanaMenit}>
                  <Stepper
                    lang={lang}
                    value={x.menit}
                    min={1}
                    max={240}
                    fmt={t.menit}
                    onChange={(menit) => ganti({ menit })}
                  />
                </span>
              )}
            />
          )}
        </BagianDialog>
      )}
      {buka === "ambil" && (
        <BagianDialog
          {...hal}
          judul={t.ambil}
          ambil={(v) => v.ambil}
          awal={a.ambil}
          pasang={(v, ambil) => ({ ...v, ambil })}
        >
          {(x, ubah) => (
            <div className="pan-angka">
              {(
                [
                  ["a", LT[lang].bankA],
                  ["b", LT[lang].bankB],
                  ["c", LT[lang].bankC],
                ] as const
              ).map(([y, nama]) => (
                <Angka
                  key={y}
                  lang={lang}
                  nama={nama}
                  hint={t.ambilHint[y]}
                  nilai={x[y]}
                  min={0}
                  max={20}
                  ubah={(n) => ubah({ [y]: n })}
                />
              ))}
            </div>
          )}
        </BagianDialog>
      )}
      {buka === "ukuran" && (
        <BagianDialog
          {...dasar}
          kunci="tim"
          kini={tim}
          judul={t.ukuran}
          sub={t.ukuranSub}
          ambil={(v) => [v.teamMin, v.teamMax]}
          awal={{ teamMin: tim.teamMin, teamMax: tim.teamMax }}
          pasang={(v, x) => ({ ...v, ...x })}
        >
          {(x, ubah) => (
            <div className="pan-angka">
              <Angka
                lang={lang}
                nama={t.min}
                hint={t.orang}
                nilai={x.teamMin}
                min={2}
                max={x.teamMax}
                ubah={(teamMin) => ubah({ teamMin })}
              />
              <Angka
                lang={lang}
                nama={t.maks}
                hint={t.orang}
                nilai={x.teamMax}
                min={x.teamMin}
                max={8}
                ubah={(teamMax) => ubah({ teamMax })}
              />
            </div>
          )}
        </BagianDialog>
      )}
      {(buka === "pemahaman" || buka === "pengerjaan" || buka === "bonus") && (
        <RubrikDialog {...dasar} a={a} bagian={buka} />
      )}
      {(buka === "baru" || (buka && typeof buka === "object")) && (
        <KriteriaDialog {...dasar} a={a} krit={buka === "baru" ? null : buka} />
      )}
      {buka === "bawaan" && (
        <Confirm
          lang={lang}
          danger
          busy={sibuk}
          title={f.atur.bawaanTanya}
          body={t.bawaanIsi}
          no={f.batal}
          yes={f.atur.bawaanYa}
          onNo={tutup}
          onYes={() => void kembalikan()}
        />
      )}
    </div>
  );
}
