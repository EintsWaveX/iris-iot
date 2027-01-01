/** The part Tubes of the panel: the groups, their topics, what they hand in, and their presentation. One job per tab. */
import { useState, useEffect } from "react";
import type { Lang } from "../../../../lib/kelas";
import type { TubesBoard } from "../../../../lib/recruitment/tubes-api";
import { useTubesBoard, useTubesGiliran, useTubesRekap } from "../../../../lib/recruitment/tubes-client";
import { useUrlState, useUrlText } from "../../../../lib/recruitment/url-state";
import LoadView, { type Waited } from "../../../ui/LoadView";
import Tabs from "../../../ui/Tabs";
import { REC } from "../../recruitmentStrings";
import { wib } from "../jadwal/bantu";
import Aturan from "./atur/Aturan";
import { useAtur } from "./atur/BagianDialog";
import Pertanyaan from "./atur/Pertanyaan";
import type { HalTubes } from "./bantu";
import Deskripsi from "./Deskripsi";
import Kelompok from "./Kelompok";
import Kumpul from "./Kumpul";
import Plotting from "./Plotting";
import Lembar, { Tertutup } from "./lembar/Lembar";
import Presentasi, { type HalGiliran } from "./Presentasi";
import Rekap from "./Rekap";
import Topik from "./Topik";
import { TB } from "./tubesKata";
import { PANEL_TAB_EVENT } from "../../../../lib/recruitment/panel-tab";

/** A page inside Tubes that belongs to one group (its description, a sheet), kept in the panel's address so Back closes it. */
/** The state is null on purpose: Astro's router then leaves Back to us. */
function useGrupTerbuka(
    kunci: "grup" | "lembar",
): [number | null, (id: number | null, oleh?: string) => void, string | null] {
    const q = (k: string) => (typeof location === "undefined" ? null : new URLSearchParams(location.search).get(k));
    const baca = () => {
        const n = Number(q(kunci));
        return Number.isInteger(n) && n > 0 ? n : null;
    };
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
    const buka = (id: number | null, oleh?: string) => {
        const u = new URL(location.href);
        if (id) u.searchParams.set(kunci, String(id));
        else u.searchParams.delete(kunci);
        // Whose sheet, when it is not the reader's own.
        if (kunci === "lembar" && oleh) u.searchParams.set("oleh", oleh);
        else if (kunci === "lembar") u.searchParams.delete("oleh");
        if (u.href !== location.href) history.pushState(null, "", u);
        window.dispatchEvent(new Event(PANEL_TAB_EVENT));
    };
    return [kini, buka, q("oleh")];
}

const BAGIAN = ["kelompok", "topik", "kumpul", "plotting", "presentasi", "rekap", "pertanyaan", "aturan"] as const;
type Bagian = (typeof BAGIAN)[number];

/** The tab the calendar is at: making the groups, handing out the topics, the work, planning the evening, the evening. */
function kini(b: TubesBoard): Bagian {
    const { now, presentasiAt, submit, locked } = b.times;
    if (presentasiAt && (now >= presentasiAt || (b.plot && wib(now).tanggal >= wib(presentasiAt).tanggal)))
        return "presentasi";
    if (!locked || !b.teams.length) return "kelompok";
    if (b.teams.some((t) => !t.drawn)) return "topik";
    return submit === "tutup" ? "plotting" : "kumpul";
}

export default function Tubes({ lang, panitia }: { lang: Lang; panitia: boolean }) {
    const papan = useTubesBoard(panitia),
        b = papan.data;
    // "tim" is the old name of the groups' tab.
    const [diminta, setBagian] = useUrlState<Bagian | "tim" | "">("tb", "", ["", "tim", ...BAGIAN]);
    const [rinci, bukaRinci] = useUrlText("rinci"),
        [grup, bukaGrup] = useGrupTerbuka("grup"),
        [lembar, bukaLembar, oleh] = useGrupTerbuka("lembar");
    // The tab stays while the board moves on under it: only the first board decides where the page opens.
    const [awal, setAwal] = useState<Bagian | null>(null);
    if (b && !awal) setAwal(kini(b));
    // The scores are for the seats that decide, the questions and rules for those that write them.
    const boleh = BAGIAN.filter((k) =>
        k === "rekap" ? b?.rights.recap : k === "pertanyaan" || k === "aturan" ? b?.rights.topics : true,
    );
    // Off the committee there is only the evening, with their own groups.
    const bagian: Bagian = !panitia
        ? "presentasi"
        : diminta === "tim"
          ? "kelompok"
          : (boleh.find((k) => k === diminta) ?? awal ?? "kelompok");
    const malam = useTubesGiliran(!panitia || bagian === "presentasi" || grup !== null || lembar !== null),
        d = malam.data,
        terbuka = d?.groups.find((g) => g.id === grup),
        dinilai = d?.groups.find((g) => g.id === lembar);
    const ubahMalam: HalGiliran["ubah"] = (f) => malam.ubah((x) => x && f(x));
    const hal: HalTubes | null = b && {
        lang,
        b,
        refresh: papan.refresh,
        ubah: (f) => papan.ubah((x) => x && f(x)),
        rinci,
        bukaRinci,
    };
    if (grup !== null && terbuka && d)
        return (
            <div className="v2">
                <Deskripsi
                    key={grup}
                    lang={lang}
                    d={d}
                    g={terbuka}
                    refresh={malam.refresh}
                    tutup={() => bukaGrup(null)}
                />
            </div>
        );
    if (lembar !== null && d)
        return (
            <div className="v2">
                {!dinilai ? (
                    <Tertutup lang={lang} kode="tanpa_hak" rekap={bagian === "rekap"} tutup={() => bukaLembar(null)} />
                ) : (
                    <Lembar
                        key={`${lembar}:${oleh}`}
                        lang={lang}
                        d={d}
                        g={dinilai}
                        oleh={oleh}
                        rekap={bagian === "rekap"}
                        refresh={malam.refresh}
                        ubah={ubahMalam}
                        desk={() => bukaGrup(lembar)}
                        tutup={() => bukaLembar(null)}
                    />
                )}
            </div>
        );
    const HAL = { kelompok: Kelompok, topik: Topik, kumpul: Kumpul, plotting: Plotting };
    const Isi = bagian in HAL ? HAL[bagian as keyof typeof HAL] : null;
    return (
        <div className="v2">
            <div className="pan-plot pan-tb">
                {hal && (
                    <Tabs
                        label={REC[lang].nav.tubes}
                        value={bagian}
                        onChange={(k) => {
                            bukaRinci("");
                            setBagian(k as Bagian);
                        }}
                        tabs={boleh.map((k) => ({ id: k, label: TB[lang].bagian[k] }))}
                    />
                )}
                {panitia && !hal ? (
                    <Muat lang={lang} q={papan} />
                ) : bagian === "rekap" ? (
                    <HalRekap lang={lang} buka={bukaLembar} />
                ) : bagian === "pertanyaan" || bagian === "aturan" ? (
                    <HalAtur lang={lang} bagian={bagian} />
                ) : Isi ? (
                    <Isi {...hal!} />
                ) : d ? (
                    <Presentasi
                        lang={lang}
                        d={d}
                        refresh={malam.refresh}
                        ubah={ubahMalam}
                        buka={bukaGrup}
                        nilai={(id) => bukaLembar(id)}
                    />
                ) : (
                    <Muat lang={lang} q={malam} />
                )}
            </div>
        </div>
    );
}

function HalRekap({ lang, buka }: { lang: Lang; buka(id: number, oleh?: string): void }) {
    const q = useTubesRekap();
    return q.data ? <Rekap lang={lang} d={q.data} refresh={q.refresh} buka={buka} /> : <Muat lang={lang} q={q} />;
}

function HalAtur({ lang, bagian }: { lang: Lang; bagian: "pertanyaan" | "aturan" }) {
    const { d, q } = useAtur(),
        Isi = bagian === "aturan" ? Aturan : Pertanyaan;
    return d ? <Isi lang={lang} d={d} segar={q.refresh} /> : <Muat lang={lang} q={q} />;
}

/** While there is nothing to show: still loading, or it failed (it keeps trying by itself). */
function Muat({ lang, q }: { lang: Lang; q: Waited }) {
    const t = TB[lang];
    return (
        <div className="pan-kosong">
            <LoadView lang={lang} poll={q} loading={t.muat} failed={t.gagalMuat} body={t.gagalMuatIsi} />
        </div>
    );
}
