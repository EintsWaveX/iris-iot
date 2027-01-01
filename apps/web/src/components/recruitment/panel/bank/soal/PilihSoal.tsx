/** The part's questions in a drawer, to jump to one from the editor. Live Coding's editor uses it too. */
import { useState } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/kelas";
import Badge from "../../../../v2/Badge";
import Drawer from "../../../../v2/Drawer";
import { BK } from "../../tes/bank/bankStrings";
import { BW } from "../bankKata";
import { Paged } from "../../../../ui/Pager";

export interface SoalPilih {
    id: number;
    judul: string;
    rinci: string;
    status: "ready" | "draft" | "void";
}
const NADA = { ready: "ok", draft: "muted", void: "danger" } as const;

export default function PilihSoal({
    lang,
    rows,
    kini,
    onPilih,
    onClose,
}: {
    lang: Lang;
    rows: SoalPilih[];
    kini: number | null;
    onPilih(id: number): void;
    onClose(): void;
}) {
    const t = BK[lang],
        w = BW[lang];
    const [q, setQ] = useState("");
    const cari = q.trim().toLowerCase(),
        list = rows.filter((x) => x.judul.toLowerCase().includes(cari));
    return (
        <Drawer open onClose={onClose} title={w.tulis.daftar} sub={t.count(list.length)} lang={lang}>
            <label className="field field--grow">
                <MagnifyingGlassIcon aria-hidden="true" />
                <input
                    type="search"
                    autoFocus
                    placeholder={t.search}
                    aria-label={t.search}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                />
            </label>
            {!list.length && <p className="small">{w.takCocok}</p>}
            <Paged items={list} id="soal-pilih" reset={[q]} size={10} lang={lang}>
                {(hal) => (
                    <ul className="pan-baris pan-tulis__pilih">
                        {hal.map((x) => (
                            <li key={x.id}>
                                <span>
                                    <button
                                        type="button"
                                        className="row11"
                                        aria-current={x.id === kini || undefined}
                                        onClick={() => onPilih(x.id)}
                                    >
                                        <b>{x.judul}</b>
                                        <small>{x.rinci}</small>
                                    </button>
                                </span>
                                <Badge tone={NADA[x.status]}>{x.status === "void" ? t.voided : t[x.status]}</Badge>
                            </li>
                        ))}
                    </ul>
                )}
            </Paged>
        </Drawer>
    );
}
