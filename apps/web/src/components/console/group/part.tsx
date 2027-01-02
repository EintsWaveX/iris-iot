/** What the four parts of a group's page share: what they are given, and the sentence each one opens with. */
import type { ReactNode } from "react";
import { CheckCircleIcon, WarningIcon } from "@phosphor-icons/react";
import type { DeskFacts, Lens, Say } from "../../../lib/console/room";
import type { Part } from "../../../lib/console/tasks";
import type { Lang } from "../../../lib/language";
import type { NilaiLive } from "../data";
import type { Kolom, Matriks } from "../RunBoard";
import type { SeelabsData } from "../seelabs/data";
import type { AsistenRef, GroupRow, SesiRunning } from "../types";
import type { HadirSlotState } from "../useHadirSlot";

export interface GroupPageProps {
    lang: Lang;
    sesi: SesiRunning;
    g: GroupRow;
    groups: GroupRow[];
    facts: DeskFacts;
    says: Record<Lens, Say>;
    part: Part;
    onPart: (p: Part) => void;
    /** One blank to bring into view (its question code). */
    soal: string | null;
    kunci: boolean;
    onKunci: (on: boolean) => void;
    mtx: Matriks | null;
    kolom: Kolom[];
    /** Who holds it (NIM). */
    owner: string | null;
    asisten: Map<string, AsistenRef>;
    me: { nim: string; kode: string };
    /** I may pair assistants and move students. */
    bolehPasang: boolean;
    nilai: NilaiLive;
    seelabs: SeelabsData | null;
    slot: HadirSlotState;
    /** The session has ended: no POV, no attendance, no board to capture from. */
    ended: boolean;
    onChanged: () => void;
    onPov: () => void;
    onAdd: () => void;
    onClose: () => void;
}

/** The sentence a part opens with. */
export function Lead({ tone, children }: { tone?: string; children: ReactNode }) {
    return (
        <p className={`lead${tone ? ` lead--${tone}` : ""}`}>
            {tone === "warn" ? (
                <WarningIcon weight="fill" aria-hidden="true" />
            ) : tone === "ok" ? (
                <CheckCircleIcon weight="fill" aria-hidden="true" />
            ) : null}
            <span>{children}</span>
        </p>
    );
}
