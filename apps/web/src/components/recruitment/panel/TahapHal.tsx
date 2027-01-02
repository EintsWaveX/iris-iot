/** The head of a part: its name; for a stage also its dates, where it stands, and its sides (the work, the scores of Tes Tulis, its Cutting). */
import type { Lang } from "../../../lib/language";
import { localeOf } from "../../../lib/app";
import { bisaGeser } from "../../../lib/recruitment/calendar";
import { bukaBagian, type Alamat } from "../../../lib/recruitment/panel-tab";
import type { RelRow } from "../../../lib/recruitment/rel";
import type { RecEvent, StageKey } from "../../../lib/recruitment/types";
import Badge from "../../ui/Badge";
import Tabs from "../../ui/Tabs";
import { REC } from "../recruitmentStrings";
import { kapanAcara } from "../waktu";
import { PN } from "./panelStrings";
import { kataCatatan } from "./Rel";

export const TAHAP_KE: Partial<Record<Alamat["tab"], StageKey>> = {
    berkas: "berkas",
    tes: "tes_tulis",
    wawancara: "wawancara",
    tubes: "tubes",
    mengajar: "mengajar",
    penerimaan: "penerimaan",
};
const KERJA: readonly RecEvent["kind"][] = [
    "review",
    "test",
    "interview",
    "work",
    "presentation",
    "teaching",
    "acceptance",
];

const hari = (iso: string, lang: Lang) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString(localeOf(lang), {
        day: "numeric",
        month: "long",
        timeZone: "UTC",
    });

/** "1 Desember sampai 3 Desember · Cutting 9 Desember · diumumkan 11 Desember, 13:00 WIB" */
function tanggalTahap(events: readonly RecEvent[], stage: StageKey, lang: Lang): string {
    const t = PN[lang].tahap,
        milik = events.filter((e) => e.stage === stage);
    const rentang = (es: readonly RecEvent[]) => {
        if (!es.length) return "";
        const a = es.map((e) => e.startsOn).sort()[0],
            b = es
                .map((e) => e.endsOn)
                .sort()
                .at(-1)!;
        return a === b ? hari(a, lang) : REC[lang].time.range(hari(a, lang), hari(b, lang));
    };
    const kerja = rentang(milik.filter((e) => KERJA.includes(e.kind))),
        cut = rentang(milik.filter((e) => e.kind === "cutting")),
        umum = milik.find((e) => e.kind === "announcement");
    return [
        kerja,
        cut && t.cutting(cut),
        umum && t.umum(hari(umum.startsOn, lang) + (umum.dayStart ? `, ${umum.dayStart} WIB` : "")),
        bisaGeser(stage) && t.geser,
    ]
        .filter(Boolean)
        .join(" · ");
}

export default function TahapHal({
    lang,
    alamat,
    events,
    baris,
    sisi,
    kerja,
}: {
    lang: Lang;
    alamat: Alamat;
    events: readonly RecEvent[];
    baris: RelRow | undefined;
    /** The sides beside the work */ sisi: NonNullable<Alamat["sub"]>[];
    /** False for somebody who watches no test room */ kerja: boolean;
}) {
    const t = PN[lang].tahap,
        { tab, sub } = alamat,
        stage = TAHAP_KE[tab];
    const temu = tab === "firstmeet" && events.find((e) => e.stage === "first_meet");
    const tanggal = temu
        ? [kapanAcara(temu, lang), temu.place].filter(Boolean).join(" · ")
        : stage && tanggalTahap(events, stage, lang);
    const tabs = [
        ...(kerja ? [{ id: "kerja", label: t.kerja }] : []),
        ...sisi.map((id) => ({ id, label: REC[lang].nav[id] })),
    ];
    return (
        <header className="pan-tahap">
            <div>
                <h2>{REC[lang].nav[tab]}</h2>
                {baris && baris.tanda !== "nanti" && (
                    <Badge tone={baris.tanda === "sudah" ? "ok" : "accent"}>
                        {baris.tanda === "sudah"
                            ? PN[lang].rel.sudah
                            : baris.catatan
                              ? kataCatatan(baris.catatan, lang)
                              : PN[lang].rel.kini}
                    </Badge>
                )}
            </div>
            {tanggal && <p className="small">{tanggal}</p>}
            {tabs.length > 1 && (
                <Tabs
                    label={REC[lang].nav[tab]}
                    tabs={tabs}
                    value={sub ?? "kerja"}
                    onChange={(k) => bukaBagian(tab, sisi.find((x) => x === k) ?? null)}
                />
            )}
        </header>
    );
}
