/** Panitia, the committee itself: who sits where, what each seat may do, and what registration uses. One job per tab. */
import { useState } from "react";
import { useTahanPergi } from "../../../../lib/belum-simpan";
import type { Lang } from "../../../../lib/kelas";
import { useRecCommittee, useRecHak, useRecSettings } from "../../../../lib/recruitment/client";
import type { RecRights } from "../../../../lib/recruitment/types";
import { useUrlState } from "../../../../lib/recruitment/url-state";
import LoadView, { type Waited } from "../../../v2/LoadView";
import Tabs from "../../../v2/Tabs";
import { REC } from "../../recruitmentStrings";
import Daftar, { type DrafDaftar } from "./Daftar";
import Divisi from "./Divisi";
import Hak, { type DrafHak } from "./Hak";
import { PK } from "./panitiaKata";

const BAGIAN = ["divisi", "hak", "daftar"] as const;
type Bagian = (typeof BAGIAN)[number];

/** A view that waits for its answer, or says that none came. */
export function Tunggu({ lang, q }: { lang: Lang; q: Waited }) {
    const t = PK[lang];
    return (
        <div className="pan-kosong">
            <LoadView lang={lang} poll={q} loading={t.muat} failed={t.gagalMuat} body={t.gagalMuatIsi} />
        </div>
    );
}

export default function Panitia({ lang, rights }: { lang: Lang; rights: RecRights | null }) {
    const [bagian, setBagian] = useUrlState<Bagian>("pt", "divisi", BAGIAN);
    const kom = useRecCommittee(true);
    const hak = useRecHak(true);
    const setelan = useRecSettings(true);
    // Kept here, so looking at another tab does not lose them.
    const [drafHak, setDrafHak] = useState<DrafHak>([]);
    const [drafDaftar, setDrafDaftar] = useState<DrafDaftar>({});
    useTahanPergi(drafHak.length > 0 || !!drafDaftar.kode || !!drafDaftar.form);
    return (
        <div className="v2">
            <div className="pan-plot pan-dv">
                <Tabs
                    label={REC[lang].nav.panitia}
                    panels
                    value={bagian}
                    onChange={(k) => setBagian(k as Bagian)}
                    tabs={BAGIAN.map((k) => ({ id: k, label: PK[lang].tab[k] }))}
                />
                <div className="pan-plot" role="tabpanel" id={`p-${bagian}`} aria-labelledby={`t-${bagian}`}>
                    {bagian === "divisi" &&
                        (kom.data ? (
                            <Divisi lang={lang} rights={rights} data={kom.data} refresh={kom.refresh} />
                        ) : (
                            <Tunggu lang={lang} q={kom} />
                        ))}
                    {bagian === "hak" &&
                        (hak.data ? (
                            <Hak
                                lang={lang}
                                data={hak.data}
                                refresh={hak.refresh}
                                ubah={(f) => hak.ubah((d) => d && f(d))}
                                draf={drafHak}
                                setDraf={setDrafHak}
                            />
                        ) : (
                            <Tunggu lang={lang} q={hak} />
                        ))}
                    {bagian === "daftar" &&
                        (setelan.data ? (
                            <Daftar
                                lang={lang}
                                data={setelan.data}
                                ubah={(f) => setelan.ubah((d) => d && f(d))}
                                refresh={setelan.refresh}
                                draf={drafDaftar}
                                setDraf={setDrafDaftar}
                                lihatCaas={rights?.candidates === true}
                            />
                        ) : (
                            <Tunggu lang={lang} q={setelan} />
                        ))}
                </div>
            </div>
        </div>
    );
}
