/** The rules of Mengajar: the rows of the rubric, and every number, name and list behind the sheet, the session and the arrival. */
import { useRef, useState, type ReactNode } from "react";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, WarningIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/kelas";
import { isFail, recPost } from "../../../../../../lib/recruitment/client";
import {
  idBaru,
  IV_DEFAULT,
  PARAMS_MAX,
  type IvParam,
} from "../../../../../../lib/recruitment/interview";
import type { VarianSetting } from "../../../../../../lib/recruitment/mengajar";
import Confirm from "../../../../../v2/Confirm";
import Field from "../../../../../v2/Field";
import Stepper from "../../../../../v2/Stepper";
import { bilang } from "../../../jadwal/bantu";
import { bi } from "../../ivStrings";
import { TP } from "../../templateStrings";
import AturDialog from "../../wawancara/aturan/AturDialog";
import ParameterDialog from "../../wawancara/aturan/ParameterDialog";
import DwiBahasa, { tukar } from "../../wawancara/DwiBahasa";
import { ubahForm, type Form } from "../../wawancara/form";
import { FK } from "../../wawancara/formKata";
import { AK } from "./aturKata";
import DuaIsian from "./DuaIsian";
import VarianDialog from "./VarianDialog";

const M = "mengajar";
const KOSONG = { id: "", en: "" };
const jam = (n: number) => `${String(n).padStart(2, "0")}.00`;
/** Jobs the web itself knows: the holder of the QR screen and whoever may stand in. */
const BERTUGAS = ["pj_luar", "pj_dalam"];
const DAFTAR = ["siap", "tugasLuar", "tugasDalam"] as const;
type Buka =
  | "waktu"
  | "rencana"
  | "datang"
  | "izin"
  | "hasil"
  | "skor"
  | "kalimat"
  | "aturan"
  | "peran"
  | "huruf"
  | "varian"
  | "kelompok"
  | "bawaan"
  | "baru"
  | (typeof DAFTAR)[number];

export default function Aturan({ lang, form }: { lang: Lang; form: Form }) {
  const f = form.t!,
    ajar = f.ajar!,
    { bisa, segar } = form,
    t = FK[lang],
    a = AK[lang],
    u = t.atur,
    p = TP[lang];
  const [buka, setBuka] = useState<Buka | IvParam | null>(null),
    [sibuk, setSibuk] = useState(false);
  const antre = useRef(Promise.resolve());
  const tutup = () => setBuka(null),
    bersama = { lang, t: f, segar, tutup };
  const varian =
    (form.semua?.find((x) => x.key === "varian")?.value as VarianSetting | undefined)?.isi ?? {};
  const namaPeran = (k: string) => bi(ajar.peran.find((x) => x.key === k)?.label ?? KOSONG, lang);
  const nama: Record<(typeof DAFTAR)[number], string> = {
    siap: u.siap,
    tugasLuar: a.tugas(namaPeran("pj_luar")),
    tugasDalam: a.tugas(namaPeran("pj_dalam")),
  };

  const baris = (k: Buka, judul: string, isi: string) => (
    <li key={k}>
      <span>
        <b>{judul}</b>
        <small className="small">{isi}</small>
      </span>
      {bisa && (
        <button
          type="button"
          className="btn btn--small"
          aria-label={`${t.ubah}: ${judul}`}
          onClick={() => setBuka(k)}
        >
          {t.ubah}
        </button>
      )}
    </li>
  );
  const angka = (
    judul: string,
    bantu: string,
    nilai: number,
    min: number,
    max: number,
    ubah: (n: number) => void,
    x: { step?: number; fmt?(n: number): string } = {},
  ) => (
    <div className="ed__row" role="group" aria-label={judul} data-penuh="">
      <span>
        <b>{judul}</b> <span className="small">{bantu}</span>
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
    judul: string,
    bantu: string,
    on: boolean,
    ubah: (on: boolean) => void,
  ): ReactNode => (
    <label className="switch" data-penuh="">
      <input type="checkbox" role="switch" checked={on} onChange={(e) => ubah(e.target.checked)} />
      <span>
        {judul}
        {bantu && <small>{bantu}</small>}
      </span>
    </label>
  );
  const isian = (judul: string, isi: ReactNode) => (
    <div className="fld" data-penuh="">
      <span>{judul}</span>
      {isi}
    </div>
  );
  /** One place up or down among the rows of its own group. Quick presses wait for each other. */
  const geser = (key: string, arah: -1 | 1) => {
    antre.current = antre.current.then(async () => {
      const r = await ubahForm(M, (k) => {
        const i = k.params.findIndex((x) => x.key === key),
          g = k.params[i]?.g;
        let j = i + arah;
        while (k.params[j] && k.params[j]!.g !== g) j += arah;
        return i < 0 || !k.params[j] ? null : { ...k, params: tukar(k.params, i, j) };
      });
      if (r !== "ok") bilang(r === "basi" ? t.basi : t.gagal, "danger");
      segar();
    });
  };
  async function kembalikan() {
    setSibuk(true);
    const r = await recPost<{ ok: true }>("setting-reset", { key: M });
    setSibuk(false);
    if (isFail(r)) return bilang(t.gagal, "danger");
    tutup();
    segar();
    bilang(u.bawaanJadi);
  }

  return (
    <div className="pan-atr">
      {form.disesuaikan && f.rev < IV_DEFAULT.mengajar.rev && (
        <div className="pan-catat">
          <WarningIcon aria-hidden="true" />
          <span>{u.lama}</span>
        </div>
      )}
      <div className="pan-atr__dua">
        <section className="card">
          <div className="card__head">
            <h3>{a.baris}</h3>
            {bisa && (
              <span className="acts">
                <button
                  type="button"
                  className="btn btn--small"
                  onClick={() => setBuka("kelompok")}
                >
                  {a.kelompok}
                </button>
                {f.params.length < PARAMS_MAX && (
                  <button type="button" className="btn btn--small" onClick={() => setBuka("baru")}>
                    <PlusIcon aria-hidden="true" />
                    {a.barisTambah}
                  </button>
                )}
              </span>
            )}
          </div>
          <p className="small">{a.barisIsi}</p>
          {ajar.rubrik.map((g) => {
            const isi = f.params.filter((x) => x.g === g.key);
            return (
              <div key={g.key} className="pan-atr__kel">
                <h4>{bi(g.label, lang)}</h4>
                <ul className="pan-baris pan-atr__par">
                  {isi.map((x, i) => (
                    <li key={x.key}>
                      <span>
                        <b>{bi(x.label, lang)}</b>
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
                            disabled={i === isi.length - 1}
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
              </div>
            );
          })}
        </section>
        <div className="pan-atr__kol">
          <section className="card">
            <div className="card__head">
              <h3>{a.kLembar}</h3>
            </div>
            <ul className="pan-baris">
              {baris(
                "skor",
                a.skor,
                a.skorIsi(ajar.wajibNilai, bi(f.levels[0]!, lang), bi(f.levels.at(-1)!, lang)),
              )}
              {baris("hasil", a.hasil, ajar.hasil.map((x) => bi(x, lang)).join(", "))}
              {baris(
                "kalimat",
                a.kalimat,
                a.kalimatIsi([ajar.catatanKedua, ajar.pesan].filter((x) => x.id).length),
              )}
              {baris("aturan", a.aturan, t.berapa(ajar.aturan.length))}
            </ul>
          </section>
          <section className="card">
            <div className="card__head">
              <h3>{a.kWaktu}</h3>
            </div>
            <ul className="pan-baris">
              {baris("waktu", a.waktu, a.waktuIsi(f.minutes))}
              {baris(
                "rencana",
                a.rencana,
                ajar.rencana.map((x) => `${bi(x.label, lang)} ${x.menit}`).join(", ") ||
                  t.berapa(0),
              )}
              {baris("datang", a.datang, a.datangIsi(ajar.datang, f.late))}
              {baris("izin", a.izin, a.izinIsi(f.excuse, ajar.alasan.length, ajar.bukti))}
            </ul>
          </section>
          <section className="card">
            <div className="card__head">
              <h3>{a.kSesi}</h3>
            </div>
            <ul className="pan-baris">
              {baris(
                "peran",
                a.peran,
                a.peranIsi(
                  f.per,
                  ajar.peran
                    .filter((x) => x.n)
                    .map((x) => `${x.n} ${bi(x.label, lang)}`)
                    .join(", "),
                ),
              )}
              {baris("huruf", a.huruf, a.hurufIsi(ajar.varian, ajar.acak))}
              {bisa &&
                baris(
                  "varian",
                  a.isiVarian,
                  a.isiVarianAda(
                    [...ajar.varian].filter((h) => varian[h]).length,
                    ajar.varian.length,
                  ),
                )}
              {DAFTAR.map((k) => baris(k, nama[k], t.berapa(f[k].length)))}
            </ul>
          </section>
        </div>
      </div>
      {bisa && form.disesuaikan && (
        <button type="button" className="btn pan-atr__bawaan" onClick={() => setBuka("bawaan")}>
          {u.bawaan}
        </button>
      )}

      {buka === "waktu" && (
        <AturDialog {...bersama} judul={a.waktu} kunci={["minutes", "maxMinutes"]}>
          {(x, ubah) => (
            <div className="pan-angka">
              {angka(
                a.waktu,
                a.waktuBantu,
                x.minutes,
                5,
                600,
                (minutes) => ubah({ minutes, maxMinutes: Math.max(minutes, x.maxMinutes) }),
                { step: 5 },
              )}
            </div>
          )}
        </AturDialog>
      )}
      {buka === "rencana" && (
        <AturDialog {...bersama} lebar judul={a.rencana} sub={a.rencanaSub} kunci={["rencana"]}>
          {(x, ubah) => (
            <DwiBahasa
              lang={lang}
              nama={a.rencana}
              nilai={x.rencana}
              ubah={(rencana) => ubah({ rencana })}
              baru={() => ({ label: KOSONG, menit: 10 })}
              tambah={a.rencanaTambah}
              panjang={80}
              maks={8}
              lain={(y, ganti) => (
                <Stepper
                  lang={lang}
                  value={y.menit}
                  min={1}
                  max={600}
                  unit={a.menit}
                  onChange={(menit) => ganti({ menit })}
                />
              )}
            />
          )}
        </AturDialog>
      )}
      {buka === "datang" && (
        <AturDialog {...bersama} judul={a.datang} kunci={["datang", "late"]}>
          {(x, ubah) => (
            <div className="pan-angka">
              {angka(
                a.datangAwal,
                a.datangAwalIsi,
                x.datang,
                0,
                240,
                (datang) => ubah({ datang }),
                { step: 5 },
              )}
              {angka(a.toleransi, a.toleransiIsi, x.late, 0, 120, (late) => ubah({ late }))}
            </div>
          )}
        </AturDialog>
      )}
      {buka === "izin" && (
        <AturDialog
          {...bersama}
          lebar
          judul={a.izin}
          kunci={["excuse", "bukti", "alasan", "makeupDays", "makeupHour"]}
        >
          {(x, ubah) => (
            <div className="pan-angka">
              {angka(
                p.excuse.name,
                p.excuse.hint,
                x.excuse,
                0,
                1440,
                (excuse) => ubah({ excuse }),
                { step: 5 },
              )}
              {angka(p.makeupDays.name, p.makeupDays.hint, x.makeupDays, 0, 14, (makeupDays) =>
                ubah({ makeupDays }),
              )}
              {angka(
                p.makeupHour.name,
                p.makeupHour.hint,
                x.makeupHour,
                0,
                23,
                (makeupHour) => ubah({ makeupHour }),
                { fmt: jam },
              )}
              {saklar(a.bukti, "", x.bukti, (bukti) => ubah({ bukti }))}
              {isian(
                a.alasan,
                <DwiBahasa
                  lang={lang}
                  nama={a.alasan}
                  nilai={x.alasan}
                  ubah={(alasan) => ubah({ alasan })}
                  baru={() => ({
                    key: idBaru(
                      "a",
                      x.alasan.map((y) => y.key),
                    ),
                    label: KOSONG,
                  })}
                  tambah={a.alasanTambah}
                  panjang={60}
                  maks={12}
                />,
              )}
            </div>
          )}
        </AturDialog>
      )}
      {buka === "hasil" && (
        <AturDialog {...bersama} lebar judul={a.hasil} sub={a.hasilSub} kunci={["hasil"]}>
          {(x, ubah) => (
            <div className="pan-soaliv">
              {x.hasil.map((y, i) => (
                <DuaIsian
                  key={i}
                  lang={lang}
                  label={a.hasilNama[i]!}
                  nilai={y}
                  ubah={(n) =>
                    ubah({ hasil: x.hasil.map((z, k) => (k === i ? n : z)) as typeof x.hasil })
                  }
                  maks={40}
                  baris={1}
                />
              ))}
            </div>
          )}
        </AturDialog>
      )}
      {buka === "skor" && (
        <AturDialog {...bersama} lebar judul={a.skor} kunci={["wajibNilai", "levels"]}>
          {(x, ubah) => (
            <div className="pan-angka">
              {saklar(a.wajib, a.wajibIsi, x.wajibNilai, (wajibNilai) => ubah({ wajibNilai }))}
              {isian(
                a.tingkat,
                <DwiBahasa
                  lang={lang}
                  nama={a.tingkat}
                  nilai={x.levels}
                  ubah={(levels) => ubah({ levels })}
                  tetap
                  panjang={40}
                />,
              )}
            </div>
          )}
        </AturDialog>
      )}
      {buka === "kalimat" && (
        <AturDialog
          {...bersama}
          lebar
          judul={a.kalimat}
          kunci={["catatanKedua", "pesan"]}
          salah={`${t.dua} ${a.grup.satuBahasa}`}
        >
          {(x, ubah) => (
            <div className="pan-soaliv">
              <DuaIsian
                lang={lang}
                label={a.atasKedua}
                nilai={x.catatanKedua}
                ubah={(catatanKedua) => ubah({ catatanKedua })}
                maks={400}
              />
              <DuaIsian
                lang={lang}
                label={a.bawahHasil}
                nilai={x.pesan}
                ubah={(pesan) => ubah({ pesan })}
                maks={400}
              />
            </div>
          )}
        </AturDialog>
      )}
      {buka === "aturan" && (
        <AturDialog {...bersama} lebar judul={a.aturan} sub={a.aturanSub} kunci={["aturan"]}>
          {(x, ubah) => (
            <DwiBahasa
              lang={lang}
              nama={a.aturan}
              nilai={x.aturan}
              ubah={(aturan) => ubah({ aturan })}
              baru={() => KOSONG}
              tambah={a.aturanTambah}
              panjang={600}
              maks={40}
            />
          )}
        </AturDialog>
      )}
      {buka === "peran" && (
        <AturDialog
          {...bersama}
          lebar
          judul={a.peran}
          sub={a.peranSub(namaPeran("pj_luar"), namaPeran("pj_dalam"))}
          kunci={["per", "peran"]}
        >
          {(x, ubah) => (
            <div className="pan-angka">
              {angka(a.penguji, a.pengujiIsi, x.per, 1, 8, (per) => ubah({ per }))}
              {isian(
                a.peranTiap,
                <DwiBahasa
                  lang={lang}
                  nama={a.peranTiap}
                  nilai={x.peran}
                  ubah={(peran) => ubah({ peran })}
                  baru={() => ({
                    key: idBaru(
                      "r",
                      x.peran.map((y) => y.key),
                    ),
                    label: KOSONG,
                    n: 1,
                  })}
                  tambah={a.peranTambah}
                  panjang={40}
                  maks={8}
                  tahan={(y) => (BERTUGAS.includes(y.key) ? a.peranTetap : undefined)}
                  lain={(y, ganti) => (
                    <Stepper
                      lang={lang}
                      value={y.n}
                      min={0}
                      max={10}
                      onChange={(n) => ganti({ n })}
                    />
                  )}
                />,
              )}
            </div>
          )}
        </AturDialog>
      )}
      {buka === "huruf" && (
        <AturDialog {...bersama} judul={a.huruf} kunci={["varian", "acak"]} salah={a.hurufKosong}>
          {(x, ubah) => (
            <div className="pan-angka">
              <Field label={a.hurufLabel} hint={a.hurufBantu}>
                <input
                  maxLength={52}
                  autoCapitalize="characters"
                  autoComplete="off"
                  value={x.varian}
                  onChange={(e) =>
                    ubah({
                      varian: [
                        ...new Set(e.target.value.toUpperCase().replace(/[^A-Z]/g, "")),
                      ].join(""),
                    })
                  }
                />
              </Field>
              {saklar(a.acak, a.acakIsi, x.acak, (acak) => ubah({ acak }))}
            </div>
          )}
        </AturDialog>
      )}
      {buka === "varian" && (
        <VarianDialog lang={lang} huruf={ajar.varian} isi={varian} segar={segar} tutup={tutup} />
      )}
      {buka === "kelompok" && (
        <AturDialog {...bersama} lebar judul={a.kelompok} sub={a.kelompokSub} kunci={["rubrik"]}>
          {(x, ubah) => (
            <DwiBahasa
              lang={lang}
              nama={a.kelompok}
              nilai={x.rubrik}
              ubah={(rubrik) => ubah({ rubrik })}
              baru={() => ({
                key: idBaru(
                  "k",
                  x.rubrik.map((y) => y.key),
                ),
                label: KOSONG,
              })}
              tambah={a.kelompokTambah}
              panjang={80}
              maks={8}
              tahan={(y) => {
                const n = f.params.filter((z) => z.g === y.key).length;
                return n ? a.kelompokIsi(n) : undefined;
              }}
            />
          )}
        </AturDialog>
      )}
      {DAFTAR.map(
        (k) =>
          buka === k && (
            <AturDialog key={k} {...bersama} lebar judul={nama[k]} sub={u.tugasIsi} kunci={[k]}>
              {(x, ubah) => (
                <DwiBahasa
                  lang={lang}
                  nama={nama[k]}
                  nilai={x[k]}
                  ubah={(n) => ubah({ [k]: n })}
                  baru={() => KOSONG}
                  tambah={u.tambah}
                />
              )}
            </AturDialog>
          ),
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
          title={u.bawaanTanya}
          body={a.bawaanIsi}
          no={t.batal}
          yes={u.bawaanYa}
          onNo={tutup}
          onYes={() => void kembalikan()}
        />
      )}
    </div>
  );
}
