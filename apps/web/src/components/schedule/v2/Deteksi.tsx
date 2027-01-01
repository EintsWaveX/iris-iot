/** Deteksi Modul Otomatis: the Admin tier postpones a week (this one or the next three), or brings it back. Each switch saves at once. */
import { useState } from "react";
import { postJson } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { tambahHari } from "../../../lib/tp";
import Dialog from "../../v2/Dialog";
import { J, pesanJ } from "../strings";
import type { DataJadwal } from "../types";
import { rentang, seninKini } from "./tanggal";
import Switch from "../../v2/Switch";

export default function Deteksi({
    lang,
    semester,
    data,
    onClose,
    onUbah,
}: {
    lang: Lang;
    semester: string;
    data: DataJadwal;
    onClose: () => void;
    onUbah: () => void;
}) {
    const t = J[lang];
    const [busy, setBusy] = useState(false);
    async function atur(senin: string, nyala: boolean) {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/schedule", {
            semester,
            tundaModul: { senin, tunda: !nyala },
        }).catch((e: { kode?: string }) => ({ ok: false, kode: e.kode }));
        setBusy(false);
        if (!r.ok) return window.Toast?.show(pesanJ(t, r.kode), "danger");
        window.Toast?.show(nyala ? t.tm.savedOn : t.tm.savedOff, "ok");
        onUbah();
    }
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.tm.title}
            sub={t.tm.intro}
            lang={lang}
            actions={
                <button type="button" className="btn btn--primary" onClick={onClose}>
                    {t.close}
                </button>
            }
        >
            <ul className="dtl">
                {[0, 1, 2, 3].map((n) => {
                    const senin = tambahHari(seninKini(), 7 * n);
                    const tunda = (data.tunda ?? []).includes(senin);
                    const m = Object.entries(data.modulMinggu ?? {}).find(([, w]) => w?.senin === senin)?.[0];
                    return (
                        <li key={senin}>
                            <span className="grid min-w-48 flex-1">
                                <b>{t.tm.minggu(n)}</b>
                                <span className="small m-0 text-muted">
                                    {rentang(lang, senin, tambahHari(senin, 5))} ·{" "}
                                    {tunda ? t.tm.paused : m ? t.tm.modul(Number(m)) : t.tm.none}
                                </span>
                            </span>
                            <Switch checked={!tunda} disabled={busy} onChange={(on) => void atur(senin, on)}>
                                <span className="sr">{`${t.tm.title}, ${t.tm.minggu(n)}`}</span>
                            </Switch>
                        </li>
                    );
                })}
            </ul>
            <p className="small">{t.tm.back}</p>
        </Dialog>
    );
}
