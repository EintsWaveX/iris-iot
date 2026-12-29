/** Tambah Asisten: a new person, their code checked while it is typed. A head role someone holds becomes a handover request. */
import { useState } from "react";
import { useTahanPergi } from "../../lib/belum-simpan";
import { divisiKepala, isKategori } from "../../lib/hak";
import { kodeLepas, sudahPergi } from "../../lib/kode-asisten";
import { J } from "../schedule/strings";
import Confirm from "../v2/Confirm";
import Dialog from "../v2/Dialog";
import Field from "../v2/Field";
import { kirim, type Ctx } from "./data";
import PilihJabatan, { pemegangLain } from "./PilihJabatan";

const KOSONG = { nama: "", nim: "", kode: "", jabatan: "anggota", divisi: "ASO", seelabs: "" };

export default function Tambah({ c, onClose }: { c: Ctx; onClose: () => void }) {
  const { data, t, lang } = c;
  const [d, setD] = useState(KOSONG);
  const [busy, setBusy] = useState(false);
  const [tanya, setTanya] = useState(false);
  const setel = (x: Partial<typeof d>) => setD((lama) => ({ ...lama, ...x }));
  const pemilik = data.orang.filter((o) => o.kode?.toUpperCase() === d.kode);
  const kodeDipakai = pemilik.some((o) => !sudahPergi(o.status));
  const nimDipakai = data.orang.some((o) => o.nim === d.nim);
  const bentrok = pemegangLain(data, d.jabatan, "");
  const siap =
    d.nama.trim().length >= 3 &&
    /^\d{8,15}$/.test(d.nim) &&
    !nimDipakai &&
    /^[A-Z]{3}$/.test(d.kode) &&
    !kodeDipakai;
  const terisi = JSON.stringify(d) !== JSON.stringify(KOSONG);
  useTahanPergi(terisi);
  const tahan = () => {
    if (terisi) setTanya(true);
    return terisi;
  };
  const tutup = () => tahan() || onClose();

  async function tambah() {
    setBusy(true);
    const divisi = (isKategori(d.jabatan) && divisiKepala(d.jabatan)) || d.divisi || null;
    const galat = await kirim(
      {
        aksi: "tambah",
        ...d,
        nama: d.nama.trim(),
        seelabs: d.seelabs.trim(),
        divisi,
        mintaSerah: !!bentrok,
      },
      t,
    );
    setBusy(false);
    window.Toast?.show(galat ?? (bentrok ? t.askSent : t.added), galat ? "danger" : "ok");
    c.muat();
    if (!galat) onClose();
  }

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        tahan={tahan}
        title={t.addTitle}
        lang={lang}
        actions={
          <>
            <button type="button" className="btn" onClick={tutup}>
              {t.cancel}
            </button>
            {bentrok && (
              <button type="button" className="btn" onClick={() => setel({ jabatan: "anggota" })}>
                {t.makeMember}
              </button>
            )}
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy || !siap}
              aria-busy={busy || undefined}
              onClick={() => void tambah()}
            >
              {bentrok ? t.ask : t.addBtn}
            </button>
          </>
        }
      >
        <Field label={t.fullName}>
          <input
            value={d.nama}
            maxLength={120}
            autoComplete="off"
            onChange={(e) => setel({ nama: e.target.value })}
          />
        </Field>
        <Field label={t.nim} error={nimDipakai ? t.err.nim_dipakai : undefined}>
          <input
            className="mono"
            value={d.nim}
            inputMode="numeric"
            maxLength={15}
            autoComplete="off"
            onChange={(e) => setel({ nim: e.target.value.replace(/\D/g, "") })}
          />
        </Field>
        <Field
          label={t.code}
          error={kodeDipakai ? t.codeTaken : undefined}
          hint={
            pemilik.length && !kodeDipakai
              ? t.codeLeft(
                  pemilik[0].nama,
                  kodeLepas(
                    d.kode,
                    data.orang.map((o) => o.kode ?? ""),
                  ),
                )
              : undefined
          }
        >
          <input
            className="mono"
            value={d.kode}
            maxLength={3}
            autoComplete="off"
            onChange={(e) => setel({ kode: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") })}
          />
        </Field>
        <PilihJabatan c={c} nilai={d.jabatan} divisi={d.divisi} bentrok={bentrok} onUbah={setel} />
        <Field label={t.seelabs}>
          <input
            className="mono"
            value={d.seelabs}
            maxLength={80}
            autoComplete="off"
            placeholder={t.seelabsPh}
            onChange={(e) => setel({ seelabs: e.target.value })}
          />
        </Field>
        <p className="small">{t.addHint}</p>
      </Dialog>
      {tanya && (
        <Confirm
          title={J[lang].unsavedTitle}
          body={J[lang].unsavedBody(t.addTitle)}
          no={J[lang].stay}
          yes={J[lang].discard}
          danger
          onYes={onClose}
          onNo={() => setTanya(false)}
          lang={lang}
        />
      )}
    </>
  );
}
