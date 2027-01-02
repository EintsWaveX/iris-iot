/** Penerimaan, the last part of the panel: the final list, the codes, confirming it, the accounts, closing the edition. One job per tab. */
import { useState } from "react";
import { WarningIcon } from "@phosphor-icons/react";
import { useTahanPergi } from "../../../../lib/unsaved";
import type { Lang } from "../../../../lib/language";
import { useRevealClock } from "../../../../lib/recruitment/admission/reveal-clock";
import type { PnListResponse } from "../../../../lib/recruitment/admission/api";
import { useRecTerima } from "../../../../lib/recruitment/admission/client";
import type { RecRights } from "../../../../lib/recruitment/types";
import { useUrlState } from "../../../../lib/recruitment/url-state";
import LoadView from "../../../ui/LoadView";
import StateView from "../../../ui/StateView";
import Tabs from "../../../ui/Tabs";
import { REC } from "../../recruitmentStrings";
import Akun from "./Akun";
import { drafKotor, susulan, type Bagian, type Draf } from "./bantu";
import Kode from "./Kode";
import Konfirmasi from "./Konfirmasi";
import { TK } from "./terimaKata";
import Tinjau from "./Tinjau";
import Tutup from "./Tutup";

const HAL = { tinjau: Tinjau, kode: Kode, konfirmasi: Konfirmasi, akun: Akun, tutup: Tutup };
const BAGIAN = Object.keys(HAL) as Bagian[];

/** The view the stage is at. */
const kini = (d: PnListResponse): Bagian =>
    d.diumumkan && (d.tanpaAkun || !d.close.closed)
        ? "akun"
        : d.close.closed
          ? "tutup"
          : d.terkunci
            ? "konfirmasi"
            : "tinjau";

export default function Terima({ lang, rights }: { lang: Lang; rights: RecRights | null }) {
    const t = TK[lang],
        q = useRecTerima(),
        d = q.data;
    const [diminta, setBagian] = useUrlState<Bagian | "">("pn", "", ["", ...BAGIAN]);
    // The view stays while the stage moves on under it: only the first answer decides where the page opens.
    const [awal, setAwal] = useState<Bagian | null>(null);
    if (d && !awal) setAwal(kini(d));
    // Typed codes live here, so looking at another tab does not lose them.
    const [draf, setDraf] = useState<Draf>({});
    useTahanPergi(!!d && drafKotor(d, draf).length > 0);
    // The announcement opens on time without a refresh, counting from the server's clock.
    useRevealClock(d?.now ?? null, d?.terkunci && !d.diumumkan ? [d.terkunci.revealAt] : [], q.refresh);
    const bagian = diminta || awal || "tinjau",
        Isi = HAL[bagian];
    return (
        <div className="v2">
            <div className="pan-plot pan-pn">
                <Tabs
                    label={REC[lang].nav.penerimaan}
                    panels
                    value={bagian}
                    onChange={(k) => setBagian(k as Bagian)}
                    tabs={BAGIAN.map((k) => ({ id: k, label: t.tab[k] }))}
                />
                <div className="pan-plot" role="tabpanel" id={`p-${bagian}`} aria-labelledby={`t-${bagian}`}>
                    {!d ? (
                        <div className="pan-kosong">
                            <LoadView
                                lang={lang}
                                poll={q}
                                loading={t.muat}
                                failed={t.gagalMuat}
                                body={t.gagalMuatIsi}
                            />
                        </div>
                    ) : !d.rows.length && bagian !== "tutup" && bagian !== "kode" ? (
                        <div className="pan-kosong">
                            <StateView kind="empty" title={t.kosong} body={t.kosongIsi} />
                        </div>
                    ) : (
                        <>
                            {susulan(d).length > 0 && bagian !== "tutup" && bagian !== "konfirmasi" && (
                                <div className="gbanner gbanner--warn">
                                    <WarningIcon aria-hidden="true" />
                                    <p>{t.konf.susulan(susulan(d).map((r) => r.nama))}</p>
                                    <button type="button" className="btn" onClick={() => setBagian("konfirmasi")}>
                                        {t.akun.ke}
                                    </button>
                                </div>
                            )}
                            <Isi
                                lang={lang}
                                d={d}
                                rights={rights}
                                boleh={d.boleh && !d.close.closed}
                                draf={draf}
                                setDraf={setDraf}
                                refresh={q.refresh}
                                buka={setBagian}
                            />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
