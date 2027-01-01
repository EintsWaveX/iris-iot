/**
 * The frame of Wawancara and Mengajar: one's own shifts, every shift with its examiners, the results, the questions and
 * the rules, and the sheet that opens over all of them. What only one of the two has comes in as `parts`.
 */
import type { ReactNode } from "react";
import type { Lang } from "../../../../lib/kelas";
import { useIvCrew, useIvMine } from "../../../../lib/recruitment/iv-client";
import { kurang } from "../../../../lib/recruitment/iv-jadwal";
import { alamatCutting, bukaBagian, PANEL_TAB_EVENT } from "../../../../lib/recruitment/panel-tab";
import type { RecRights, CutStage } from "../../../../lib/recruitment/types";
import { useUrlText } from "../../../../lib/recruitment/url-state";
import LoadView from "../../../ui/LoadView";
import Tabs from "../../../ui/Tabs";
import { REC } from "../../recruitmentStrings";
import { wib } from "../jadwal/bantu";
import { KS } from "../kandidat/kandidatStrings";
import { useForm, type Form, type Tahap } from "./wawancara/form";
import { FK } from "./wawancara/formKata";
import Jadwal from "./wawancara/Jadwal";
import Slotku from "./wawancara/Slotku";
import { useEffect, useState } from "react";
import { CUT_STAGES } from "../../../../lib/recruitment/types";

/** The open interview sheet in the panel's address: whose, which step, to read only, and from which Cutting. */
interface BukaLembar {
    id: number;
    /** A question group's key, "simpul" or "putus"; empty: the start */
    langkah: string;
    lihat: boolean;
    dari: CutStage | null;
}

function baca(): BukaLembar | null {
    if (typeof location === "undefined") return null;
    const q = new URLSearchParams(location.search),
        id = Number(q.get("lembar"));
    return Number.isInteger(id) && id > 0
        ? {
              id,
              langkah: q.get("langkah") ?? "",
              lihat: q.get("lihat") === "1",
              dari: CUT_STAGES.find((s) => s === q.get("dari")) ?? null,
          }
        : null;
}

/** The state is null on purpose: Astro's router then leaves Back to us. */
function useLembarTerbuka(): [BukaLembar | null, (x: Partial<BukaLembar> | null) => void] {
    const [kini, setKini] = useState(baca);
    useEffect(() => {
        const on = () => setKini(baca());
        window.addEventListener(PANEL_TAB_EVENT, on);
        window.addEventListener("popstate", on);
        return () => {
            window.removeEventListener(PANEL_TAB_EVENT, on);
            window.removeEventListener("popstate", on);
        };
    }, []);
    /** Another sheet (or none) is a new entry for Back; a step of the same sheet is not. */
    const buka = (x: Partial<BukaLembar> | null) => {
        const u = new URL(location.href),
            nu = x && { langkah: "", ...(x.id === undefined || x.id === kini?.id ? kini : null), ...x };
        for (const [k, v] of Object.entries({
            lembar: nu?.id,
            langkah: nu?.langkah,
            lihat: nu?.lihat ? 1 : "",
            dari: nu?.dari,
        }))
            if (v) u.searchParams.set(k, String(v));
            else u.searchParams.delete(k);
        if (u.href !== location.href) history[nu?.id === kini?.id ? "replaceState" : "pushState"](null, "", u);
        window.dispatchEvent(new Event(PANEL_TAB_EVENT));
    };
    return [kini, buka];
}

// ===== Types =====

export interface IvProps {
    lang: Lang;
    rights: RecRights | null;
    panitia: boolean;
    hariIni: string;
    /** PJ of a shift: may open its QR screen without the attendance right */
    qrShift: boolean;
}

export interface SheetProps {
    lang: Lang;
    buka: BukaLembar;
    langkah(langkah: string): void;
    /** Where the way back leads, in words */
    kembali: string;
    tutup(): void;
    /** From reading to changing, for a control seat */
    bolehkan(): void;
}

export interface ResultsProps {
    lang: Lang;
    /** The CaAs whose drawer is open, from the address */
    rinci: string;
    bukaRinci(id: string): void;
    bukaLembar(id: number, lihat: boolean): void;
}

interface Parts {
    stage: Tahap;
    /** The address of the results tab */
    resultsId: "nilai" | "rekap";
    /** Whoever may not read everyone's results gets no tab, or the tab under this name */
    ownResults?: string;
    labels: Record<string, string>;
    /** What is loading, and what could not be loaded */
    loading: string;
    failed: string;
    /** The way back from a sheet that was opened here */
    back: string;
    Results(p: ResultsProps): ReactNode;
    sheet(p: SheetProps, slots: NonNullable<ReturnType<typeof useIvMine>["data"]>["slots"]): ReactNode;
    Questions(p: { lang: Lang; form: Form }): ReactNode;
    Rules(p: { lang: Lang; form: Form }): ReactNode;
    /** What the schedule may do besides plotting examiners */
    schedule?: { hadir: boolean; geser: boolean };
}

// ===== Page =====

export default function TahapIv({ lang, rights, panitia, hariIni, qrShift, parts }: IvProps & { parts: Parts }) {
    const { stage, resultsId, Results } = parts;
    const [asked, setAsked] = useUrlText("iv");
    const [rinci, setRinci] = useUrlText("rinci");
    const [sheet, openSheet] = useLembarTerbuka();
    const mine = useIvMine(stage),
        crew = useIvCrew(stage, panitia);
    const all = rights?.plotting === true,
        bank = rights?.bank === true;

    const tabs = [
        "mine",
        ...(panitia ? ["jadwal"] : []),
        ...(all || parts.ownResults ? [resultsId] : []),
        ...(bank ? ["template", "aturan"] : []),
    ];
    // Without a shift of one's own: the schedule while there are shifts to come, the results after.
    const last = crew.data?.slots.at(-1),
        over = !!last && wib(last.startsAt).tanggal < hariIni;
    const first = mine.data?.slots.length !== 0 || !panitia ? "mine" : over && all ? resultsId : "jadwal",
        tab = tabs.includes(asked) ? asked : first;
    const short = crew.data?.slots
        .filter((s) => wib(s.startsAt).tanggal >= hariIni)
        .reduce((n, s) => n + s.booths.filter((b) => kurang(b.pair, crew.data!.template.per)).length, 0);

    if (sheet) {
        // The way back leads to where the sheet was opened: these tabs, or the Cutting that sent them here.
        const from = sheet.dari && alamatCutting(sheet.dari),
            clear = { lembar: null, langkah: null, lihat: null, dari: null };
        const props: SheetProps = {
            lang,
            buka: sheet,
            langkah: (langkah) => openSheet({ langkah }),
            kembali: from ? KS[lang].backTo(REC[lang].nav[from.sub ?? from.tab]) : parts.back,
            tutup: () => (from ? bukaBagian(from.tab, from.sub, clear) : openSheet(null)),
            bolehkan: () => openSheet({ lihat: false, langkah: sheet.langkah }),
        };
        return (
            <div className="v2" key={`${sheet.id}-${sheet.lihat}`}>
                {parts.sheet(props, mine.data?.slots ?? [])}
            </div>
        );
    }

    const words = { loading: parts.loading, failed: parts.failed };
    const content = () => {
        if (tab === resultsId)
            return (
                <Results
                    lang={lang}
                    rinci={rinci}
                    bukaRinci={setRinci}
                    bukaLembar={(id, lihat) => openSheet({ id, lihat })}
                />
            );
        if (tab === "template" || tab === "aturan")
            return <FormPart lang={lang} stage={stage} Part={tab === "template" ? parts.Questions : parts.Rules} />;
        if (tab === "jadwal")
            return crew.data ? (
                <Jadwal
                    lang={lang}
                    stage={stage}
                    data={crew.data}
                    can={rights?.plotPengawas === true}
                    {...parts.schedule}
                    hariIni={hariIni}
                    refresh={crew.refresh}
                    ubah={(f) => crew.ubah((d) => d && f(d))}
                />
            ) : (
                <Waiting lang={lang} poll={crew} {...words} />
            );
        return mine.data ? (
            <Slotku
                lang={lang}
                stage={stage}
                data={mine.data}
                hariIni={hariIni}
                qr={rights?.attendance === true}
                qrShift={qrShift}
                buka={(id) => openSheet({ id })}
                refresh={mine.refresh}
            />
        ) : (
            <Waiting lang={lang} poll={mine} {...words} />
        );
    };

    return (
        <div className="v2">
            <div className="pan-plot">
                <Tabs
                    label={REC[lang].nav[stage]}
                    value={tab}
                    onChange={(k) => {
                        setRinci("");
                        setAsked(k);
                    }}
                    tabs={tabs.map((id) => ({
                        id,
                        label: (id === resultsId && !all && parts.ownResults) || parts.labels[id]!,
                        ...(id === "jadwal" && short && { n: short, tone: "warn" as const }),
                    }))}
                />
                {content()}
            </div>
        </div>
    );
}

// ===== Parts =====

const Waiting = (p: Parameters<typeof LoadView>[0]) => (
    <div className="pan-kosong">
        <LoadView {...p} />
    </div>
);

/** The questions and the rules read the same setting. */
function FormPart({ lang, stage, Part }: { lang: Lang; stage: Tahap; Part: Parts["Rules"] }) {
    const form = useForm(stage),
        t = FK[lang];
    return form.t ? (
        <Part lang={lang} form={form} />
    ) : (
        <Waiting lang={lang} poll={form.poll} loading={t.muat} failed={t.gagalMuat} />
    );
}
