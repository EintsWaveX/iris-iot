/** Hak Akses: what each seat may do, one seat at a time. Only the Ketua's seat and the Pencipta change it; the server checks again. */
import { useState } from "react";
import type { Lang } from "../../../../lib/language";
import { isFail, recGet, recPost } from "../../../../lib/recruitment/client";
import { PERAN, ubahHak, type HakConfig, type Peran } from "../../../../lib/recruitment/rights";
import { RIGHTS_KEYS, type HakConfigResponse, type RecRights } from "../../../../lib/recruitment/types";
import Badge from "../../../ui/Badge";
import Confirm from "../../../ui/Confirm";
import { saat } from "../../waktu";
import { bilang } from "../jadwal/bantu";
import { PN } from "../panelStrings";
import { PK } from "./panitiaKata";
import Switch from "../../../ui/Switch";
import SaveBar from "../../../ui/SaveBar";

/** The switches that wait for Simpan, in the order they were pressed: they go over whatever stands when they are saved. */
export type DrafHak = [keyof RecRights, Peran, boolean][];
const pakaiDraf = (c: HakConfig, draf: DrafHak): HakConfig => draf.reduce((x, [k, p, v]) => ubahHak(x, k, p, v), c);
/** How many cells differ. */
const beda = (a: HakConfig, b: HakConfig) =>
    RIGHTS_KEYS.reduce((n, k) => n + PERAN.filter((p) => a.peran[k].includes(p) !== b.peran[k].includes(p)).length, 0);

/** Saves over the newest table, so a colleague's change in the meantime stays. */
async function simpanHak(f: (kini: HakConfig) => HakConfig): Promise<HakConfig | null> {
    for (let sisa = 3; ; sisa--) {
        const kini = await recGet<HakConfigResponse>("rights-config");
        if (isFail(kini)) return null;
        const r = await recPost<{ ok: true; config: HakConfig }>("rights-save", {
            ...f(kini.config),
            at: kini.at,
        });
        if (!isFail(r)) return r.config;
        if (r.kode !== "setelan_berubah" || !sisa) return null;
    }
}

export default function Hak({
    lang,
    data,
    refresh,
    ubah,
    draf,
    setDraf,
}: {
    lang: Lang;
    data: HakConfigResponse;
    refresh(): void;
    ubah(f: (d: HakConfigResponse) => HakConfigResponse): void;
    draf: DrafHak;
    setDraf(d: DrafHak): void;
}) {
    const t = PK[lang].hak;
    const [peran, setPeran] = useState<Peran>("ketua");
    const [tanya, setTanya] = useState<"nyala" | "padam" | "resetTanya" | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const { config, canManage: boleh } = data;
    const tampil = pakaiDraf(config, draf),
        n = beda(tampil, config);
    const nama = (p: Peran) => (p === "tanpa" ? t.tanpa : PN[lang].division[p]);

    function tekan(k: keyof RecRights, v: boolean) {
        const baru: DrafHak = [...draf, [k, peran, v]];
        setDraf(beda(pakaiDraf(config, baru), config) ? baru : []);
    }
    async function kirim(f: () => Promise<HakConfig | null>, lalu?: () => void) {
        setSibuk(true);
        const ok = await f();
        if (ok) ubah((d) => ({ ...d, config: ok, custom: tanya !== "resetTanya" }));
        setSibuk(false);
        setTanya(null);
        refresh();
        bilang(ok ? t.disimpan : t.gagal, ok ? "ok" : "danger");
        if (ok) lalu?.();
    }
    const simpan = () =>
        kirim(
            () => simpanHak((c) => pakaiDraf(c, draf)),
            () => setDraf([]),
        );
    const jawab = () =>
        tanya === "resetTanya"
            ? kirim(
                  async () => {
                      const r = await recPost<{ ok: true; config: HakConfig }>("rights-reset");
                      return isFail(r) ? null : r.config;
                  },
                  () => setDraf([]),
              )
            : // The switches that wait are not saved along with it.
              kirim(() => simpanHak((c) => ({ ...c, semua: tanya === "nyala" })));

    return (
        <>
            <div className="pan-hkatas">
                <p className="small">{boleh ? t.lede : data.practice ? t.latihan : t.hanya}</p>
                <span className="small" data-oleh="">
                    <Badge tone={n ? "warn" : data.custom ? "accent" : "muted"}>
                        {n ? t.lencana.draf : data.custom ? t.lencana.diubah : t.lencana.bawaan}
                    </Badge>
                    {data.by && data.at && t.oleh(data.by, saat(data.at, lang))}
                </span>
            </div>
            <section className="card pan-hksemua">
                <Switch
                    data-semua=""
                    checked={config.semua}
                    disabled={!boleh || sibuk}
                    onChange={(on) => setTanya(on ? "nyala" : "padam")}
                    end
                >
                    <span>
                        <b>{t.semua}</b>
                        <span className="small">{t.semuaIsi}</span>
                    </span>
                </Switch>
            </section>
            <section className="card">
                <div className="seg seg--wrap" role="group" aria-label={t.kursi}>
                    {PERAN.map((p) => (
                        <button key={p} type="button" aria-pressed={peran === p} onClick={() => setPeran(p)}>
                            {nama(p)}
                        </button>
                    ))}
                </div>
                {config.semua && <p className="small">{t.mati}</p>}
                <div
                    className="pan-hkdaftar"
                    role="group"
                    aria-label={nama(peran)}
                    data-mati={config.semua || undefined}
                >
                    {RIGHTS_KEYS.map((k) => (
                        <Switch
                            key={k}
                            data-hak={k}
                            checked={tampil.peran[k].includes(peran)}
                            disabled={!boleh || sibuk}
                            onChange={(on) => tekan(k, on)}
                            end
                        >
                            <span>
                                <b>{t.nama[k][0]}</b>
                                {t.nama[k][1] && <span className="small">{t.nama[k][1]}</span>}
                            </span>
                        </Switch>
                    ))}
                </div>
            </section>
            <div className="pan-hkatas">
                <p className="small">{t.tetap}</p>
                {boleh && data.custom && (
                    <button type="button" className="btn" disabled={sibuk} onClick={() => setTanya("resetTanya")}>
                        {t.reset}
                    </button>
                )}
            </div>
            {n > 0 && (
                <SaveBar
                    busy={sibuk}
                    discard={t.buang}
                    onDiscard={() => setDraf([])}
                    save={t.simpan}
                    onSave={() => void simpan()}
                >
                    {t.ubahan(n)}
                </SaveBar>
            )}
            {tanya && (
                <Confirm
                    lang={lang}
                    title={t[tanya][0]!}
                    body={t[tanya][1]!}
                    no={PK[lang].batal}
                    yes={t[tanya][2]!}
                    danger={tanya === "nyala"}
                    busy={sibuk}
                    onNo={() => setTanya(null)}
                    onYes={() => void jawab()}
                />
            )}
        </>
    );
}
