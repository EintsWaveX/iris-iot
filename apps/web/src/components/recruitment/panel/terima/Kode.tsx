/** The three-letter codes of who is accepted: typed and checked here, and what the CaAs themselves asked for. */
import type { Lang } from "../../../../lib/kelas";
import { kodeLepas } from "../../../../lib/kode-asisten";
import { usulKode, type KodeCek } from "../../../../lib/recruitment/penerimaan";
import type { PnListResponse, PnRow } from "../../../../lib/recruitment/terima-api";
import Field from "../../../v2/Field";
import {
  bisaKode,
  diterima,
  drafKotor,
  kodeKini,
  periksaKode,
  useKirim,
  type HalPn,
} from "./bantu";
import { TK } from "./terimaKata";
import { Paged } from "../../../ui/Pager";

/** What is wrong with a code, naming who has it. */
function sebab(lang: Lang, d: PnListResponse, cek: Map<number, KodeCek>, id: number): string {
  const s = TK[lang].kode.salah,
    c = cek.get(id);
  if (!c?.problem) return "";
  if (c.problem === "dipakai")
    return s.dipakai(d.taken.find((x) => !x.pergi && x.kode === c.code)?.nama ?? "Asisten");
  return c.problem === "ganda"
    ? s.ganda(d.rows.find((r) => r.id !== id && cek.get(r.id)?.code === c.code)?.nama ?? "")
    : s[c.problem];
}

/** Whoever left and still has this code: it goes over once the accounts are made. */
function bekas(lang: Lang, d: PnListResponse, kode: string): string | undefined {
  const o = d.taken.find((x) => x.pergi && x.kode === kode);
  return (
    o &&
    TK[lang].kode.bekas(
      o.nama,
      kodeLepas(
        kode,
        d.taken.map((x) => x.kode),
      ),
    )
  );
}

export default function Kode({ lang, d, boleh, draf, setDraf, refresh }: HalPn) {
  const t = TK[lang].kode,
    { sibuk, kirim } = useKirim(lang, refresh);
  const rows = diterima(d),
    cek = periksaKode(d, draf),
    kotor = drafKotor(d, draf),
    usul = boleh ? rows.filter((r) => r.usul) : [];
  /** What the server has for them; a proposal from the name is not kept yet. */
  const ada = (r: PnRow) => (r.saved ? r.code : null);
  const basi = (r: PnRow) =>
    !!draf[r.id] && draf[r.id].dari !== ada(r) && draf[r.id].kode !== ada(r);
  const lepas = (ids: number[]) =>
    setDraf((x) =>
      Object.fromEntries(Object.entries(x).filter(([id]) => !ids.includes(Number(id)))),
    );
  const tulis = (r: PnRow, kode: string, coba?: string[]) =>
    setDraf((x) => ({ ...x, [r.id]: { kode, dari: x[r.id] ? x[r.id].dari : ada(r), coba } }));
  function usulkan(r: PnRow) {
    const kini = kodeKini(r, draf),
      coba = [...(draf[r.id]?.coba ?? []), kini];
    const lain = [
      ...d.taken.map((x) => x.kode),
      ...rows.filter((x) => x !== r).map((x) => kodeKini(x, draf)),
    ];
    // Pressing it again goes on to the next one; after the last it starts over.
    const kode = usulKode(r.nama, new Set([...lain, ...coba])) ?? usulKode(r.nama, new Set(lain));
    if (kode) tulis(r, kode, kode === coba[0] ? [] : coba);
  }
  async function simpan() {
    const items = kotor.map((r) => ({ id: r.id, code: draf[r.id].kode, dari: draf[r.id].dari }));
    // Letters typed while it was being saved stay, on top of what is saved now.
    if (await kirim("pn-codes", { items }, t.disimpan))
      setDraf((x) =>
        Object.fromEntries(
          Object.entries(x).flatMap(([id, v]) => {
            const i = items.find((y) => y.id === Number(id));
            return !i ? [[id, v]] : v.kode === i.code ? [] : [[id, { ...v, dari: i.code }]];
          }),
        ),
      );
  }
  const jawab = (r: PnRow, pakai: boolean) =>
    void kirim(
      "pn-usul",
      { id: r.id, jawab: pakai ? "pakai" : "tolak", kode: r.usul!.kode },
      t.dijawab(r.nama, pakai ? r.usul!.kode : r.code!),
    );
  return (
    <>
      {usul.length > 0 && (
        <section className="card pan-pnusul" aria-labelledby="pn-usul">
          <div className="card__head">
            <h3 id="pn-usul">{t.usul}</h3>
          </div>
          <p className="small">{t.usulIsi}</p>
          <Paged items={usul} id="kode-usul" size={10} lang={lang}>
            {(hal) => (
              <ul className="pan-baris">
                {hal.map((r) => {
                  const u = r.usul!.kode,
                    lama = bekas(lang, d, u),
                    punya =
                      d.taken.find((x) => !x.pergi && x.kode === u)?.nama ??
                      rows.find((x) => x !== r && x.code === u)?.nama;
                  return (
                    <li key={r.id}>
                      <span>
                        <b>{r.nama}</b>
                        <small>{t.minta(r.code!, u)}</small>
                        {punya ? (
                          <small data-buruk>{t.salah.dipakai(punya)}</small>
                        ) : (
                          lama && <small>{lama}</small>
                        )}
                      </span>
                      <button
                        type="button"
                        className="btn btn--small"
                        disabled={sibuk}
                        onClick={() => jawab(r, false)}
                      >
                        {t.tetap(r.code!)}
                      </button>
                      <button
                        type="button"
                        className="btn btn--small btn--primary"
                        disabled={sibuk || !!punya}
                        onClick={() => jawab(r, true)}
                      >
                        {t.pakai(u)}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Paged>
        </section>
      )}
      <section className="card">
        <p className="small">{t.jelas}</p>
        <Paged items={rows} id="kode" size={10} lang={lang}>
          {(hal) => (
            <ul className="pan-pnkodes">
              {hal.map((r) => {
                const kode = kodeKini(r, draf),
                  galat = sebab(lang, d, cek, r.id);
                return (
                  <li key={r.id}>
                    <span className="pan-pnsiapa">
                      <b>{r.nama}</b>
                      <span className="small">
                        {r.promotedNim
                          ? t.akun
                          : r.punya
                            ? (r.punya.status === "aktif" ? t.punya : t.kembali)(
                                t.status[r.punya.status] ?? r.punya.status,
                              )
                            : r.saved || draf[r.id]
                              ? r.nim
                              : t.dariNama}
                      </span>
                    </span>
                    {boleh && bisaKode(r) ? (
                      <>
                        <Field
                          label={t.kolom(r.nama)}
                          error={galat}
                          hint={galat ? undefined : bekas(lang, d, kode)}
                        >
                          <input
                            maxLength={3}
                            autoComplete="off"
                            autoCapitalize="characters"
                            spellCheck={false}
                            value={kode}
                            onChange={(e) => tulis(r, e.target.value.toUpperCase())}
                          />
                        </Field>
                        <button
                          type="button"
                          className="btn btn--small"
                          aria-label={t.usulkanUntuk(r.nama)}
                          onClick={() => usulkan(r)}
                        >
                          {t.usulkan}
                        </button>
                        {basi(r) && (
                          <div className="pan-pnbasi" role="status">
                            <span className="small">{t.basi(ada(r) ?? r.code ?? "")}</span>
                            <button
                              type="button"
                              className="btn btn--small"
                              onClick={() => lepas([r.id])}
                            >
                              {t.pakai(ada(r) ?? r.code ?? "")}
                            </button>
                            <button
                              type="button"
                              className="btn btn--small"
                              onClick={() =>
                                setDraf((x) => ({ ...x, [r.id]: { ...x[r.id], dari: ada(r) } }))
                              }
                            >
                              {t.tetap(kode)}
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        {galat && <p className="fld__error">{galat}</p>}
                        <b className="mono">{kode}</b>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Paged>
      </section>
      {boleh && kotor.length > 0 && (
        <div className="savebar">
          <span role="status">{t.belumSimpan(kotor.length)}</span>
          <span className="acts">
            <button
              type="button"
              className="btn"
              disabled={sibuk}
              onClick={() => setDraf(() => ({}))}
            >
              {t.buang}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={sibuk || kotor.some((r) => cek.get(r.id)?.problem || basi(r))}
              onClick={() => void simpan()}
            >
              {t.simpan}
            </button>
          </span>
        </div>
      )}
    </>
  );
}
