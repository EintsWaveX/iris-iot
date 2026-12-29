/** The assistant accounts: made once everybody may know, celebrated, and what is left to do for them. */
import { useState } from "react";
import {
  ArrowCounterClockwiseIcon,
  CheckIcon,
  ConfettiIcon,
  LockSimpleIcon,
  UserCheckIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { href } from "../../../../lib/app";
import type { PnActivateResponse, PnAkun, PnRiwayat } from "../../../../lib/recruitment/terima-api";
import Badge from "../../../v2/Badge";
import Confirm from "../../../v2/Confirm";
import StateView from "../../../v2/StateView";
import RollbackDialog, { ringkasPn } from "../rollback/RollbackDialog";
import { RB } from "../rollback/rollbackStrings";
import { diterima, jamWib, useKirim, type HalPn } from "./bantu";
import { DaftarKode } from "./Konfirmasi";
import Rayakan from "./Rayakan";
import { TK } from "./terimaKata";
import { Paged } from "../../../ui/Pager";

const IKON: Record<PnRiwayat["apa"], typeof CheckIcon> = {
  kunci: LockSimpleIcon,
  akun: UserCheckIcon,
  batal: ArrowCounterClockwiseIcon,
};

export default function Akun({ lang, d, boleh, refresh, buka }: HalPn) {
  const t = TK[lang].akun,
    k = TK[lang].konf,
    U = RB[lang].pnUndo,
    { sibuk, kirim } = useKirim(lang, refresh);
  const [tanya, setTanya] = useState(false),
    [batal, setBatal] = useState(false),
    [baru, setBaru] = useState<PnAkun[] | null>(null);
  const rows = diterima(d).filter((r) => r.hasil === "lolos"),
    belum = rows.filter((r) => !r.promotedNim),
    sudah = rows.filter((r) => r.promotedNim),
    usulan = belum.filter((r) => r.usul).length;
  async function aktifkan() {
    const r = await kirim<PnActivateResponse>("pn-activate", { dilihat: belum.map((x) => x.id) });
    setTanya(false);
    if (r) setBaru([...r.created, ...r.again]);
  }
  const riwayat = d.riwayat.length > 0 && (
    <section className="card" aria-labelledby="pn-riwayat">
      <div className="card__head">
        <h3 id="pn-riwayat">{t.riwayat}</h3>
      </div>
      <Paged items={d.riwayat} id="terima-akun" size={10} lang={lang}>
        {(hal) => (
          <ol className="pan-riwayat">
            {hal.map((x) => {
              const Ikon = IKON[x.apa];
              return (
                <li key={`${x.at}${x.apa}`} data-buruk={x.apa === "batal" || undefined}>
                  <i aria-hidden="true">
                    <Ikon />
                  </i>
                  <div>
                    <b>{t.baris[x.apa](x.n)}</b>
                    <span className="small">
                      {x.by} · {jamWib(x.at, lang)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Paged>
    </section>
  );
  if (!d.diumumkan)
    return (
      <>
        <div className="pan-kosong">
          {d.terkunci ? (
            <StateView
              kind="empty"
              title={t.nanti}
              body={t.nantiIsi(jamWib(d.terkunci.revealAt, lang))}
            />
          ) : (
            <StateView
              kind="empty"
              title={t.dulu}
              body={t.duluIsi}
              action={
                <button type="button" className="btn" onClick={() => buka("konfirmasi")}>
                  {t.ke}
                </button>
              }
            />
          )}
        </div>
        {riwayat}
      </>
    );
  return (
    <>
      {belum.length > 0 && usulan > 0 && (
        <div className="gbanner gbanner--warn">
          <WarningIcon aria-hidden="true" />
          <p>{t.usulan(usulan)}</p>
          <button type="button" className="btn" onClick={() => buka("kode")}>
            {t.jawab}
          </button>
        </div>
      )}
      {!rows.length && (
        <div className="pan-kosong">
          <StateView kind="empty" title={TK[lang].konf.nol} />
        </div>
      )}
      {d.latihan && !belum.length && <p className="small">{t.latihan}</p>}
      {belum.length > 0 && (
        <section className="card" aria-labelledby="pn-belum">
          <div className="card__head">
            <h3 id="pn-belum">{t.belum}</h3>
            {/* Also after closing: nobody who was accepted is locked out of their account. */}
            {d.boleh && (
              <button
                type="button"
                className="btn btn--primary"
                disabled={sibuk}
                onClick={() => setTanya(true)}
              >
                {t.aktifkan(belum.length)}
              </button>
            )}
          </div>
          <DaftarKode lang={lang} rows={belum} />
        </section>
      )}
      {boleh && !sudah.length && (
        <div className="acts">
          <button type="button" className="btn btn--text-danger" onClick={() => setBatal(true)}>
            {k.buka}
          </button>
        </div>
      )}
      <div className="pan-pndua">
        {sudah.length > 0 && (
          <div className="pan-pnkol">
            <section className="card" aria-labelledby="pn-sudah">
              <div className="card__head">
                <h3 id="pn-sudah">{t.sudah}</h3>
                <Badge tone="ok">{sudah.length}</Badge>
              </div>
              <DaftarKode lang={lang} rows={sudah} />
              <div className="acts">
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    setBaru(sudah.map((r) => ({ nim: r.nim, nama: r.nama, kode: r.code! })))
                  }
                >
                  <ConfettiIcon aria-hidden="true" />
                  {t.rayakan}
                </button>
                {boleh && (
                  <button
                    type="button"
                    className="btn btn--text-danger"
                    onClick={() => setBatal(true)}
                  >
                    {U.button}
                  </button>
                )}
              </div>
            </section>
            {!belum.length && (
              <section className="card" aria-labelledby="pn-berikut">
                <div className="card__head">
                  <h3 id="pn-berikut">{t.berikut}</h3>
                  <a className="btn btn--small" href={href(lang, "/team")}>
                    {t.tim}
                  </a>
                </div>
                <ul className="pan-pnlist">
                  <li>{t.divisi}</li>
                  <li>{t.masuk}</li>
                </ul>
              </section>
            )}
          </div>
        )}
        {riwayat}
      </div>
      {tanya && (
        <Confirm
          lang={lang}
          title={t.judul(belum.length)}
          body={[t.isi, usulan > 0 && t.usulan(usulan)].filter(Boolean).join(" ")}
          no={TK[lang].batal}
          yes={t.aktifkan(belum.length)}
          busy={sibuk}
          onNo={() => setTanya(false)}
          onYes={() => void aktifkan()}
        />
      )}
      <RollbackDialog
        open={batal}
        onOpenChange={setBatal}
        lang={lang}
        aksi="pn-undo"
        body={{}}
        title={sudah.length ? U.title : k.bukaJudul}
        intro={sudah.length ? U.intro : k.bukaUmum}
        kata={U.kata}
        jalankan={sudah.length ? U.run : k.buka}
        selesai={sudah.length ? U.done : k.dibuka}
        ringkas={ringkasPn}
        bolehPaksa
        onDone={refresh}
      />
      {baru && <Rayakan lang={lang} baru={baru} onClose={() => setBaru(null)} />}
    </>
  );
}
