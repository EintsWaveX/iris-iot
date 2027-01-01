/**
 * /modules: the four modules, for everyone. Above them, for a guest and a praktikan, the lab's sky: each group of the
 * running session as a star that brightens with its right blanks. An asisten who may set the schedule opens and locks a
 * module from its card.
 */
import { useEffect, useState } from "react";
import { getJson, useMe, useSessionNow } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import type { Lang } from "../../../lib/kelas";
import { setModuleAccess } from "../../../lib/module-access";
import { useTampil } from "../../../lib/proyektor";
import { dengar } from "../../../lib/siaran";
import { getAksesState } from "../../../scripts/modul-akses";
import { H } from "../../home/homeStrings";
import { MK } from "../../home/modulStrings";
import Badge from "../../v2/Badge";
import PageHeader from "../../v2/PageHeader";
import KartuModul, { type ModulKartu } from "./KartuModul";
import Langit, { type Lab } from "./Langit";
import Switch from "../../v2/Switch";

export default function DaftarModul({ lang, modules }: { lang: Lang; modules: ModulKartu[] }) {
    const t = MK[lang];
    const h = H[lang];
    // On the projector an asisten sees what the group's praktikan see: no access switches.
    const me = useTampil(useMe());
    const asisten = me?.role === "asisten";
    const atur = asisten && me.hak?.jadwal === true;
    const now = useSessionNow(!!me);
    const [akses, setAkses] = useState<{
        terbuka: number[];
        jurnal: number[];
        asisten: boolean;
    } | null>(null);
    useEffect(() => {
        if (!me) return;
        const baca = (segar = false) => void getAksesState(true, segar).then(setAkses);
        baca();
        const biasa = () => baca();
        window.addEventListener("iris:akses-berubah", biasa);
        // Another asisten opened a module, or a practicum ended.
        const lepas = dengar(["akses", "sesi"], () => baca(true));
        return () => {
            window.removeEventListener("iris:akses-berubah", biasa);
            lepas();
        };
    }, [me]);
    const langit = me !== undefined && !asisten;
    // Signed in: each group's star; a guest gets the counts only.
    const lab = usePoll(
        () => getJson<{ ok: boolean; sesi: Lab | null }>(`/api/session/lab${me ? "?saya=1" : ""}`),
        60_000,
        langit,
        ["sesi", "jadwal", "jawaban"],
        15_000,
        me ? 1 : 0,
    );
    const kini = me ? now.data?.modul : lab.data?.sesi?.modul;

    function ubah(modul: number, buka: boolean) {
        // The switch moves now; the reload after the save confirms it.
        setAkses((a) => a && { ...a, terbuka: buka ? [...a.terbuka, modul] : a.terbuka.filter((x) => x !== modul) });
        void setModuleAccess(modul, buka, lang);
    }

    // A praktikan's module of today leads the list.
    const urut =
        me?.role === "praktikan"
            ? [...modules].sort((a, b) => Number(b.modul === kini) - Number(a.modul === kini))
            : modules;
    if (me === undefined || (me?.role === "praktikan" && now.updatedAt === null && !now.errors))
        return (
            <div className="v2">
                <div className="wrap das">
                    <div className="das-tunggu" aria-busy="true">
                        <span />
                        <span />
                        <span />
                    </div>
                </div>
            </div>
        );
    return (
        <div className="v2">
            <div className="wrap das">
                <PageHeader
                    title={asisten ? t.title : h.title}
                    context={asisten ? (atur ? t.ledeA : t.lede) : h.lede}
                />
                {langit && !(lab.errors && !lab.data) && (
                    <Langit
                        lang={lang}
                        lab={lab.data?.sesi}
                        milik={me?.kelompok && now.data?.milikSaya !== false ? [me.kelompok] : []}
                    />
                )}
                {!asisten && (
                    <div className="mods-h">
                        <h2>{t.title}</h2>
                        <p>{t.lede}</p>
                    </div>
                )}
                <ul className="mgrid">
                    {urut.map((m) => {
                        const buka = akses?.terbuka.includes(m.modul);
                        return (
                            <li key={m.modul}>
                                <KartuModul
                                    lang={lang}
                                    m={m}
                                    tingkat={asisten ? "h2" : "h3"}
                                    tanda={
                                        <>
                                            {kini === m.modul && <Badge tone="ok">{t.run}</Badge>}
                                            {asisten && akses && (
                                                <Badge tone={buka ? "ok" : "muted"}>{buka ? t.open : t.locked}</Badge>
                                            )}
                                            {me?.role === "praktikan" &&
                                                kini !== m.modul &&
                                                !akses?.asisten &&
                                                akses?.jurnal.includes(m.modul) && <Badge tone="ok">{t.done}</Badge>}
                                        </>
                                    }
                                    kaki={
                                        atur &&
                                        akses && (
                                            <Switch
                                                aria-label={t.accessOf(m.modul)}
                                                checked={!!buka}
                                                onChange={(on) => ubah(m.modul, on)}
                                                end
                                            >
                                                {t.access}
                                            </Switch>
                                        )
                                    }
                                />
                            </li>
                        );
                    })}
                </ul>
                {me === null && (
                    <>
                        <div className="mods-h">
                            <h2>{h.flowTitle}</h2>
                        </div>
                        <ol className="alur3">
                            {(
                                [
                                    [h.before, h.beforeList],
                                    [h.during, h.duringList],
                                    [h.after, h.afterList],
                                ] as const
                            ).map(([judul, isi]) => (
                                <li key={judul} className="card">
                                    <h3>{judul}</h3>
                                    <ul>
                                        {isi.map((x) => (
                                            <li key={x}>{x}</li>
                                        ))}
                                    </ul>
                                </li>
                            ))}
                        </ol>
                    </>
                )}
            </div>
        </div>
    );
}
