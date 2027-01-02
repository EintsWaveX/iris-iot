/** What the session's score table and the Konsol's group page share: saving a box, the Hadir switch, and the card under a box. */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { blankOf } from "../../../lib/scores/entry";
import type { Lang } from "../../../lib/language";
import Dialog from "../../ui/Dialog";
import { S } from "../../console/strings";
import { l1Anggota, l1DariSistem, type NilaiLive } from "../../console/data";
import type { GroupRow, NilaiAnggota, NilaiKelompok } from "../../console/types";
import PartGuide from "./PartGuide";
import { PICK } from "./ScoreCell";
import { SC } from "./scoreStrings";
import type { Strings } from "../../console/strings";

/** The Tidak Hadir mark, for both score tables: marking sets every field to 0, unmarking removes the zeros. Both say what happened. */
/** Does marking this member Tidak Hadir overwrite real scores (so it asks first)? */
const adaNilai = (a: NilaiAnggota) => Object.values(a.skor).some((v) => v != null && v !== 0);

/** Marks or unmarks Tidak Hadir and says what happened (shared with the v2 score table). */
async function tandaiAbsen(t: Strings, nilai: NilaiLive, a: NilaiAnggota, on: boolean, holder: string) {
    const r = await nilai.setAbsen(a.nim, on);
    if (r === "ok") window.Toast?.show(on ? t.absenOn(a.nama) : t.absenOff(a.nama), "ok");
    else if (r === "owner") window.Toast?.show(t.notOwner(holder), "danger");
    else window.Toast?.show(t.fail, "danger");
}

export function useScoreActions(lang: Lang, nilai: NilaiLive, holderName: (kid: number) => string) {
    const ct = S[lang];
    const [ask, setAsk] = useState<{ a: NilaiAnggota; kid: number } | null>(null);
    async function save(nim: string, part: string, kid: number, raw: string) {
        const r = await nilai.save(nim, part, raw);
        if (r === "range") window.Toast?.show(ct.scoreRange, "danger");
        else if (r === "owner") window.Toast?.show(ct.notOwner(holderName(kid)), "danger");
        else if (r === "fail") window.Toast?.show(ct.fail, "danger");
    }
    /** Hadir off asks first when it would put zeros over real scores. */
    function hadir(a: NilaiAnggota, kid: number, present: boolean) {
        if (!present && adaNilai(a)) setAsk({ a, kid });
        else void tandaiAbsen(ct, nilai, a, !present, holderName(kid));
    }
    const dialog = ask && (
        <Dialog
            open
            onClose={() => setAsk(null)}
            title={ct.absenTitle}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={() => setAsk(null)}>
                        {SC[lang].cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => {
                            void tandaiAbsen(ct, nilai, ask.a, true, holderName(ask.kid));
                            setAsk(null);
                        }}
                    >
                        {ct.absenConfirm}
                    </button>
                </>
            }
        >
            <p>{ct.absenBody(ask.a.nama)}</p>
        </Dialog>
    );
    return { save, hadir, dialog };
}

/** The guide of the box in focus: whose value it is comes from its row; a box outside the students (Isi Sekaligus) shows what is typed. */
export function CellGuide({
    lang,
    focus,
    typed,
    kelompok,
    groups,
}: {
    lang: Lang;
    focus: HTMLInputElement | null;
    typed: string | null;
    kelompok: NilaiKelompok[];
    /** The live roster, for the blanks an automatic L1 comes from. */
    groups: GroupRow[];
}) {
    const row = focus?.closest<HTMLElement>("tr[data-nim]");
    const g = kelompok.find((k) => k.nomor === Number(row?.dataset.g));
    const m = g?.anggota.find((a) => a.nim === row?.dataset.nim);
    const part = focus?.dataset.part ?? "";
    const now = g && m ? (part === "L1" ? l1Anggota(m, g.l1) : m.skor[part]) : undefined;
    return (
        <CellPop anchor={focus}>
            {focus && (m || !row) && (
                <PartGuide
                    lang={lang}
                    part={part}
                    value={typed ? Number(typed) : now}
                    auto={
                        part === "L1" && g && m && l1DariSistem(m)
                            ? (blankOf(
                                  g,
                                  groups.find((x) => x.id === g.id),
                              ) ?? null)
                            : undefined
                    }
                    onPick={(n) => focus.dispatchEvent(new CustomEvent(PICK, { detail: n }))}
                />
            )}
        </CellPop>
    );
}

/** The card under the cell in focus (above it when there is no room below); none for a cell that cannot be typed in.
 *  In the top layer, so neither the footer nor a scrolling side cuts it off. */
function CellPop({ anchor, children }: { anchor: HTMLInputElement | null; children: ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
    useLayoutEffect(() => {
        ref.current?.togglePopover(!!anchor);
        if (!anchor || !ref.current) return setPos(null);
        const place = () => {
            const r = anchor.getBoundingClientRect();
            const h = ref.current!.offsetHeight;
            const w = ref.current!.offsetWidth;
            const top = r.bottom + 6 + h < innerHeight - 8 ? r.bottom + 6 : Math.max(8, r.top - 6 - h);
            setPos({
                top,
                left: Math.max(8, Math.min(r.left, document.documentElement.clientWidth - w - 8)),
            });
        };
        place();
        addEventListener("scroll", place, true);
        addEventListener("resize", place);
        return () => {
            removeEventListener("scroll", place, true);
            removeEventListener("resize", place);
        };
    }, [anchor]);
    return (
        <div ref={ref} className="cellpop" popover="manual" style={pos ?? undefined}>
            {children}
        </div>
    );
}
