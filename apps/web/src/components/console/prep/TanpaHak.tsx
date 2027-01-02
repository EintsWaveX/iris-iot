/**
 * Read only, and why. Module Access, Brief, Slides and
 * Schematics change only with the Jadwal right (Kepala Divisi and Inti,
 * lib/rights.ts). Before, every Asisten saw working controls that answered a
 * plain "failed" on save; now the editors show the content without them
 * and say who can change it.
 */
import { LockSimpleIcon } from "@phosphor-icons/react";
import { dict, useMe } from "../../../lib/app";
import type { Lang } from "../../../lib/language";

const T = dict({
    id: "Hanya bisa dilihat. Mengubahnya butuh hak Jadwal, yang dipegang Kepala Divisi dan Inti.",
    en: "View only. Changing this needs the Schedule right, held by the Division Heads and the Core team.",
});

/** Whether I may change what the Jadwal right guards. */
export function useBolehJadwal(): boolean {
    return useMe()?.hak?.jadwal === true;
}

export default function TanpaHak({ lang }: { lang: Lang }) {
    return (
        <div
            className="flex items-center gap-2.5 py-3 px-4 rounded-ctl border border-dashed border-hairline-strong bg-surface-3"
            role="note"
        >
            <LockSimpleIcon className="flex-none" size={20} aria-hidden="true" />
            <span>{T[lang]}</span>
        </div>
    );
}

export const tanpaHakTeks = (lang: Lang) => T[lang];
