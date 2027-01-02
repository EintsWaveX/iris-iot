/** One seat's sheet: beside the seats on a wide screen, a drawer on a smaller one. The note saves itself, and the sheet stays until it did. */
import { XIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import type { ConsoleSeat, ConsoleView } from "../../../../../lib/recruitment/exam/room-api";
import Drawer from "../../../../ui/Drawer";
import Tabs from "../../../../ui/Tabs";
import type { Simpan } from "../../caas/useSimpan";
import { RG } from "../ruang/ruangStrings";
import LembarKursi from "./LembarKursi";
import Pelanggaran from "./Pelanggaran";
import { KO } from "./konsolStrings";
import Field from "../../../../ui/Field";
import { pukul } from "./bantu";
import { Paged } from "../../../../ui/Pager";

/** Notes on a seat: mine, which saves itself, and what the other proctors wrote. */
function Catatan({ lang, v, s, catatan }: { lang: Lang; v: ConsoleView; s: ConsoleSeat; catatan: Simpan }) {
    const d = RG[lang].con.drawer,
        k = KO[lang].lembar,
        lain = v.notes.filter((n) => n.candidateId === s.candidateId && !n.mine);
    return (
        <>
            <section>
                <Field label={k.catatanKu} hint={`${d.notePh}. ${k.simpanSendiri}`}>
                    <textarea
                        rows={5}
                        maxLength={1000}
                        value={catatan.teks}
                        onChange={(e) => catatan.set(e.target.value)}
                        onBlur={() => void catatan.simpan()}
                    />
                </Field>
                <p className="small" role="status">
                    {catatan.kotor ? k.belum : catatan.teks ? k.tersimpan : ""}
                </p>
            </section>
            <section>
                <h5>{d.notes}</h5>
                {lain.length === 0 ? (
                    <p className="small">{k.sepi}</p>
                ) : (
                    <Paged items={lain} id="tes-catatan" size={5} lang={lang}>
                        {(hal) => (
                            <ul className="pan-baris">
                                {hal.map((n) => (
                                    <li key={n.authorNim}>
                                        <span>
                                            {n.text}
                                            <small>
                                                {n.authorNama} · {pukul(n.at)}
                                            </small>
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Paged>
                )}
            </section>
        </>
    );
}

export interface LembarProps {
    lang: Lang;
    v: ConsoleView;
    now: number;
    s: ConsoleSeat;
    online: boolean | null;
    refresh(): void;
}
const TAB = ["kursi", "langgar", "catatan"] as const;
export type Tab = (typeof TAB)[number];

interface LembarIsi extends LembarProps {
    /** Which tab, and my note: held by the console, so a column that turns into a drawer keeps both. */
    tab: Tab;
    onTab(t: Tab): void;
    catatan: Simpan;
    laci: boolean;
    onClose(): void;
}

export default function Lembar(p: LembarIsi) {
    const { lang, v, s, laci, onClose, tab, onTab, catatan } = p,
        t = KO[lang].lembar,
        id = s.candidateId;
    const tutup = async () => (await catatan.simpan()) && onClose();
    const sub = RG[lang].con.drawer.sub(s.nim, s.no, s.kit?.code ?? null);
    const tabs = (
        <Tabs
            label={t.tabs}
            panels
            value={tab}
            onChange={(x) => onTab(x as Tab)}
            tabs={TAB.map((x) => ({
                id: x,
                label: t.tab[x],
                ...(x === "langgar" && s.pending.length > 0 && { n: s.pending.length, tone: "warn" as const }),
            }))}
        />
    );
    const isi = (
        <div className="pan-lembar__isi" role="tabpanel" id={`p-${tab}`} aria-labelledby={`t-${tab}`}>
            {tab === "kursi" && <LembarKursi key={id} {...p} />}
            {tab === "langgar" && <Pelanggaran key={id} {...p} />}
            {tab === "catatan" && <Catatan lang={lang} v={v} s={s} catatan={catatan} />}
        </div>
    );
    if (laci)
        return (
            <Drawer
                open
                lang={lang}
                title={s.nama}
                sub={sub}
                tabs={<div className="pan-laci__tab">{tabs}</div>}
                onClose={onClose}
                tahan={() => {
                    if (!catatan.kotor) return false;
                    void tutup();
                    return true;
                }}
            >
                {isi}
            </Drawer>
        );
    return (
        <section className="pan-lembar" aria-label={s.nama}>
            <div className="pan-lembar__atas">
                <div>
                    <h4>{s.nama}</h4>
                    <p className="small">{sub}</p>
                </div>
                <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    aria-label={t.tutup}
                    onClick={() => void tutup()}
                >
                    <XIcon aria-hidden="true" />
                </button>
            </div>
            {tabs}
            {isi}
        </section>
    );
}
