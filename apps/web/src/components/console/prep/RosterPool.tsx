/** The semester's praktikan beside the groups: who has no group yet, search, class, and adding people. */
import { useMemo, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { MagnifyingGlassIcon, PlusIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../lib/language";
import { hariLabel, kelasLabel } from "../../../lib/labels";
import type { Anggota, Grup } from "../../../lib/session/preparation";
import { P } from "../prepStrings";
import { PS } from "./persiapanStrings";
import { ImporDialog, TambahDialog } from "./PraktikanDialogs";
import Seret from "./Seret";
import type { Praktikan, Roster } from "./useRoster";
import { Paged } from "../../ui/Pager";

export default function RosterPool({
    lang,
    r,
    bebas,
    duduk,
    kunci,
    grup,
    onMasuk,
}: {
    lang: Lang;
    r: Roster;
    bebas: Praktikan[];
    duduk: Set<string>;
    kunci: boolean;
    grup: Grup[];
    onMasuk: (x: Anggota, nomor?: number) => void;
}) {
    const p = P[lang];
    const v = PS[lang];
    const [semua, setSemua] = useState(false);
    const [kelas, setKelas] = useState<"" | "reguler" | "internasional">("");
    const [cari, setCari] = useState("");
    const [buka, setBuka] = useState<"tambah" | "impor" | null>(null);
    const { setNodeRef, isOver } = useDroppable({ id: "daftar", disabled: kunci });
    const daftar = r.daftar ?? [];
    const ada = useMemo(() => new Set((r.daftar ?? []).map((x) => x.nim)), [r.daftar]);
    const q = cari.trim().toLowerCase();
    const tampak = (semua ? daftar : bebas).filter(
        (x) => (!kelas || x.kelas === kelas) && `${x.nama} ${x.nim}`.toLowerCase().includes(q),
    );
    const bebasNim = new Set(bebas.map((x) => x.nim));
    const di = (x: Praktikan) =>
        x.asisten
            ? p.jugaAsisten(x.asisten)
            : duduk.has(x.nim)
              ? p.inGroup
              : x.tempat && !bebasNim.has(x.nim)
                ? p.inOtherSlot(hariLabel(x.tempat.hari, lang), x.tempat.slot)
                : null;

    return (
        <aside ref={setNodeRef} className="card pool" aria-labelledby="pool-h" data-over={isOver || undefined}>
            <div className="card__head">
                <h2 id="pool-h">{p.poolTitle}</h2>
                <span className="acts">
                    <button type="button" className="btn btn--small" onClick={() => setBuka("impor")}>
                        <UploadSimpleIcon aria-hidden="true" />
                        {p.importXlsx}
                    </button>
                    <button type="button" className="btn btn--small" onClick={() => setBuka("tambah")}>
                        <PlusIcon aria-hidden="true" />
                        {p.add}
                    </button>
                </span>
            </div>
            <label className="field">
                <MagnifyingGlassIcon aria-hidden="true" />
                <span className="sr">{p.search}</span>
                <input type="search" placeholder={p.search} value={cari} onChange={(e) => setCari(e.target.value)} />
            </label>
            <div className="seg" role="group" aria-label={p.filterLabel}>
                <button type="button" aria-pressed={!semua} onClick={() => setSemua(false)}>
                    {p.fFree}
                </button>
                <button type="button" aria-pressed={semua} onClick={() => setSemua(true)}>
                    {p.fAll}
                </button>
            </div>
            <div className="seg" role="group" aria-label={p.kelas}>
                {(["", "reguler", "internasional"] as const).map((k) => (
                    <button key={k} type="button" aria-pressed={kelas === k} onClick={() => setKelas(k)}>
                        {k ? kelasLabel(k, lang) : v.allClasses}
                    </button>
                ))}
            </div>
            {r.daftarGagal ? (
                <p className="small" role="alert">
                    {v.poolFail}{" "}
                    <button type="button" className="linkbtn" onClick={r.muatUlang}>
                        {v.retry}
                    </button>
                </p>
            ) : (
                r.daftar && (
                    <p className="small">{p.poolCount(daftar.filter((x) => !x.asisten).length, bebas.length)}</p>
                )
            )}
            <Paged items={tampak} id="roster-pool" reset={[q, kelas]} size={10} lang={lang}>
                {(hal) => (
                    <ul className="pool__list">
                        {hal.map((x) => {
                            const bisa = !kunci && bebasNim.has(x.nim);
                            const isi = (
                                <>
                                    <span className="pool__who">
                                        <b>{x.nama}</b>
                                        <span className="small mono">{x.nim}</span>
                                        <span className="small">
                                            {[kelasLabel(x.kelas, lang), di(x)].filter(Boolean).join(" · ")}
                                        </span>
                                    </span>
                                    {bisa && (
                                        <button
                                            type="button"
                                            className="btn btn--small"
                                            aria-label={`${v.place}: ${x.nama}`}
                                            onClick={() => onMasuk(x)}
                                        >
                                            <PlusIcon aria-hidden="true" />
                                            {v.place}
                                        </button>
                                    )}
                                </>
                            );
                            // Only a free name can be dragged from here: a seated one is already draggable in its group, and an id must be there once.
                            return bisa ? (
                                <Seret key={x.nim} nim={x.nim} nama={x.nama} mati={false}>
                                    {isi}
                                </Seret>
                            ) : (
                                <li key={x.nim} data-nim={x.nim}>
                                    {isi}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Paged>
            {r.daftar && !tampak.length && (
                <p className="small">{!semua && !bebas.length ? v.allPlaced : p.poolEmpty}</p>
            )}
            {buka === "tambah" && (
                <TambahDialog
                    lang={lang}
                    ada={ada}
                    grup={grup}
                    kunci={kunci}
                    onMasuk={onMasuk}
                    onSelesai={r.muatUlang}
                    onTutup={() => setBuka(null)}
                />
            )}
            {buka === "impor" && (
                <ImporDialog lang={lang} ada={ada} onSelesai={r.muatUlang} onTutup={() => setBuka(null)} />
            )}
        </aside>
    );
}
