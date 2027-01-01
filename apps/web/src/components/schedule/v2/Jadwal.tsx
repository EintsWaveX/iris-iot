/**
 * Jadwal (page 07): who teaches which slot. The address keeps what is open: `?tab=modul|kalender|impor` and `?semester=2027-genap`.
 * The Konsol links with `?sorot=1&slot=2-2`: my slots lit, that slot flashed.
 */
import { useEffect, useState } from "react";
import {
    CalendarBlankIcon,
    CalendarDotsIcon,
    CaretRightIcon,
    GearSixIcon,
    MagicWandIcon,
    SquaresFourIcon,
    UploadSimpleIcon,
    UserSwitchIcon,
} from "@phosphor-icons/react";
import { getJson, type Me } from "../../../lib/app";
import { hakPenuh } from "../../../lib/hak";
import { usePoll } from "../../../lib/hooks";
import { semesterDariTanggal } from "../../../lib/jadwal-parser";
import type { Lang } from "../../../lib/kelas";
import { tambahHari } from "../../../lib/tp";
import Dialog from "../../v2/Dialog";
import PageHeader from "../../v2/PageHeader";
import StateView from "../../v2/StateView";
import Tabs from "../../v2/Tabs";
import { J } from "../strings";
import type { DataJadwal } from "../types";
import { useTanyaPergi } from "./BelumDisimpan";
import Deteksi from "./Deteksi";
import Impor from "./Impor";
import { JS } from "./jadwalStrings";
import Kalender from "./Kalender";
import Minggu, { type Slot } from "./Minggu";
import PerModul from "./PerModul";
import { labelSemester, semesterPilihan } from "./semester";
import Setelan from "./Setelan";
import SlotSheet from "./SlotSheet";
import { hariIni, hariTanggal, rentang, seninKini } from "./tanggal";

type Tab = "minggu" | "modul" | "kalender" | "impor";

export default function Jadwal({ lang, me }: { lang: Lang; me: Me }) {
    const t = J[lang];
    const v = JS[lang];
    const kini = semesterDariTanggal(hariIni());
    const pilihan = semesterPilihan(kini);
    const [q] = useState(() => new URLSearchParams(location.search));
    const [semester, setSemester] = useState(() => pilihan.find((s) => s === q.get("semester")) ?? kini);
    const [mau, setMau] = useState(q.get("tab") as Tab | null);
    const [sorot, setSorot] = useState(q.get("sorot") === "1");
    const [fokus, setFokus] = useState((): Slot | null =>
        /^[1-6]-[1-4]$/.test(q.get("slot") ?? "")
            ? { hari: Number(q.get("slot")![0]), slot: Number(q.get("slot")![2]) }
            : null,
    );
    const [dialog, setDialog] = useState<"semester" | "setelan" | "deteksi" | null>(null);
    /** The empty semester that is being filled slot by slot. */
    const [manual, setManual] = useState("");
    const [buka, setBuka] = useState<Slot | null>(null);
    const { jaga, pergi, dialog: tanya } = useTanyaPergi(lang);
    const keTab = (x: Tab, f: Slot | null = null) =>
        pergi(() => {
            setFokus(f);
            setMau(x);
        });

    const jadwal = usePoll(
        () =>
            getJson<{ ok: boolean } & DataJadwal>(`/api/session/schedule?semester=${semester}`).then((d) =>
                d.ok ? d : Promise.reject(new Error("jadwal")),
            ),
        120_000,
        true,
        ["jadwal", "tim"],
        0,
        semester,
    );
    const data = jadwal.data;
    const aku = (me.kode ?? "").toUpperCase();
    const penuh = me.hak?.jadwal === true;
    const label = labelSemester(semester, t);

    const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
        { id: "minggu", label: v.tabs.minggu, icon: <SquaresFourIcon aria-hidden="true" /> },
    ];
    if (penuh || data?.jadwal.some((j) => aku && j.pj?.toUpperCase() === aku))
        tabs.push({ id: "modul", label: v.tabs.modul, icon: <UserSwitchIcon aria-hidden="true" /> });
    // The calendar is the current semester's: the server builds it from the open TP windows.
    if (semester === kini)
        tabs.push({
            id: "kalender",
            label: v.tabs.kalender,
            icon: <CalendarBlankIcon aria-hidden="true" />,
        });
    if (penuh) tabs.push({ id: "impor", label: v.tabs.impor, icon: <UploadSimpleIcon aria-hidden="true" /> });
    const tab = tabs.find((x) => x.id === mau)?.id ?? "minggu";

    useEffect(() => {
        const x = new URLSearchParams(location.search);
        const taruh = (k: string, nilai: string | null) => (nilai ? x.set(k, nilai) : x.delete(k));
        taruh("semester", semester === kini ? null : semester);
        taruh("tab", mau === "minggu" ? null : mau);
        history.replaceState(history.state, "", `${location.pathname}${x.size ? `?${x}` : ""}${location.hash}`);
    }, [semester, mau]);

    function pindah(s: string) {
        setDialog(null);
        if (s !== semester)
            pergi(() => {
                setFokus(null);
                setSemester(s);
            });
    }

    const isi = () => {
        if (tab === "kalender") return <Kalender lang={lang} />;
        if (jadwal.errors > 0 && !data)
            return (
                <StateView
                    kind="error"
                    title={t.loadFail}
                    action={
                        <button type="button" className="btn btn--primary" onClick={jadwal.refresh}>
                            {t.retry}
                        </button>
                    }
                />
            );
        if (!data)
            return (
                <div className="h-96 rounded-card bg-surface-1 motion-safe:animate-pulse" aria-busy="true">
                    <span className="sr">{v.loading}</span>
                </div>
            );
        if (tab === "minggu" && !data.jadwal.length && manual !== semester)
            return (
                <StateView
                    kind="empty"
                    title={v.noneFor(label)}
                    body={penuh ? v.noneForBody : v.noneForRo}
                    action={
                        <span className="acts">
                            {penuh && (
                                <button type="button" className="btn btn--primary" onClick={() => keTab("impor")}>
                                    {t.import}
                                </button>
                            )}
                            {penuh && (
                                <button type="button" className="btn" onClick={() => setManual(semester)}>
                                    {v.byHand}
                                </button>
                            )}
                            {semester !== kini && (
                                <button type="button" className="btn" onClick={() => pindah(kini)}>
                                    {v.backTo(labelSemester(kini, t))}
                                </button>
                            )}
                        </span>
                    }
                />
            );
        if (tab === "modul")
            return (
                <PerModul
                    key={semester}
                    lang={lang}
                    semester={semester}
                    data={data}
                    aku={aku}
                    penuh={penuh}
                    fokus={fokus}
                    jaga={jaga}
                    onUbah={jadwal.refresh}
                    onJadwal={(x) =>
                        pergi(() => {
                            setFokus(x);
                            setMau("minggu");
                            setBuka(x);
                        })
                    }
                />
            );
        if (tab === "impor")
            return (
                <Impor
                    key={semester}
                    lang={lang}
                    semester={semester}
                    label={label}
                    data={data}
                    aku={aku}
                    jaga={jaga}
                    pergi={pergi}
                    onUbah={jadwal.refresh}
                    onSelesai={() => {
                        jadwal.refresh();
                        setMau("minggu");
                    }}
                />
            );
        return (
            <Minggu
                lang={lang}
                data={data}
                kini={semester === kini}
                aku={aku}
                penuh={penuh}
                sorot={sorot}
                onSorot={setSorot}
                fokus={fokus}
                onBuka={setBuka}
            />
        );
    };

    return (
        <div className="wrap jad">
            <PageHeader
                title={t.title}
                context={v.sub}
                action={
                    <div className="acts">
                        <button type="button" className="btn slotbtn" onClick={() => setDialog("semester")}>
                            <span className="small">{t.semester}</span>
                            <b>{label}</b>
                            <CaretRightIcon weight="bold" aria-hidden="true" />
                        </button>
                        {data &&
                            semester === kini &&
                            me.tier &&
                            hakPenuh({ tier: me.tier, badges: me.badges ?? [] }) && (
                                <button type="button" className="btn" onClick={() => setDialog("deteksi")}>
                                    <MagicWandIcon aria-hidden="true" />
                                    {t.tm.open}
                                </button>
                            )}
                        {data && penuh && (
                            <button
                                type="button"
                                className="icon-btn"
                                aria-label={t.setTitle}
                                title={t.setTitle}
                                onClick={() => setDialog("setelan")}
                            >
                                <GearSixIcon aria-hidden="true" />
                            </button>
                        )}
                    </div>
                }
            />
            <Tabs label={t.title} tabs={tabs} value={tab} onChange={(id) => keTab(id as Tab)} panels />
            {/* A postponed week, this one or one ahead, for everyone to see. */}
            {semester === kini &&
                (data?.tunda ?? [])
                    .filter((senin) => senin >= seninKini())
                    .map((senin) => (
                        <p key={senin} className="gbanner gbanner--warn" role="status">
                            <CalendarDotsIcon aria-hidden="true" />
                            <span>
                                {t.tm.notice(
                                    rentang(lang, senin, tambahHari(senin, 5)),
                                    hariTanggal(lang, tambahHari(senin, 7)),
                                )}
                            </span>
                        </p>
                    ))}
            <section className="gpanel" id={`p-${tab}`} role="tabpanel" aria-labelledby={`t-${tab}`}>
                {isi()}
            </section>
            {buka && data && (
                <SlotSheet
                    key={`${buka.hari}-${buka.slot}`}
                    {...buka}
                    lang={lang}
                    data={data}
                    semester={semester}
                    kini={semester === kini}
                    aku={aku}
                    penuh={penuh}
                    onClose={() => setBuka(null)}
                    onPerModul={
                        tabs.some((x) => x.id === "modul")
                            ? () => {
                                  setBuka(null);
                                  keTab("modul", buka);
                              }
                            : undefined
                    }
                    onUbah={jadwal.refresh}
                />
            )}
            {tanya}
            {dialog === "setelan" && data && (
                <Setelan lang={lang} jendela={data.jendela} onClose={() => setDialog(null)} onUbah={jadwal.refresh} />
            )}
            {dialog === "deteksi" && data && (
                <Deteksi
                    lang={lang}
                    semester={semester}
                    data={data}
                    onClose={() => setDialog(null)}
                    onUbah={jadwal.refresh}
                />
            )}
            <Dialog open={dialog === "semester"} onClose={() => setDialog(null)} title={t.semester} lang={lang}>
                <ul className="slotlist">
                    {pilihan.map((s) => (
                        <li key={s}>
                            <button
                                type="button"
                                className="slotrow"
                                aria-pressed={s === semester}
                                onClick={() => pindah(s)}
                            >
                                <b>{labelSemester(s, t)}</b>
                                {s === kini && <span className="badge">{v.semKini}</span>}
                            </button>
                        </li>
                    ))}
                </ul>
            </Dialog>
        </div>
    );
}
