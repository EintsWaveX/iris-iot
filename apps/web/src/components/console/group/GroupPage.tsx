/** One group's page at the Konsol's right: who it is and who holds it, then its four parts. Every part opens
 *  with the sentence its desk says. */
import { useState, type CSSProperties, type ReactNode } from "react";
import {
    CheckIcon,
    CodeIcon,
    ExamIcon,
    EyeIcon,
    SwapIcon,
    UserCheckIcon,
    UsersIcon,
    WaveSineIcon,
    XIcon,
} from "@phosphor-icons/react";
import { jamMenit, postJson } from "../../../lib/app";
import type { Part } from "../../../lib/console/tasks";
import { jamServer } from "../../../lib/clock";
import { kelompokLabel } from "../../../lib/labels";
import { tampil } from "../../../lib/session/group-number";
import { namaAsisten } from "../../../lib/team/people";
import Tabs from "../../ui/Tabs";
import { usePasangan } from "../data";
import { ROOM } from "../roomStrings";
import { SIDE } from "../sideStrings";
import { S, pesan } from "../strings";
import AnggotaPart from "./AnggotaPart";
import BlankPart from "./BlankPart";
import DataPart from "./DataPart";
import GantiAsisten from "./GantiAsisten";
import NilaiPart from "./NilaiPart";
import type { GroupPageProps } from "./part";
import Badge from "../../ui/Badge";

/**
 * A group's SeeLabs KLP next to its name: its members' own KLPs, so a
 * susulan group of students from several KLPs reads "KLP 12 · 15". Nothing when none is known.
 */
function KlpBadge({ klp }: { klp?: string[] }) {
    if (!klp?.length) return null;
    return (
        <Badge tone="muted">
            <span className="mono">{`KLP ${klp.join(" · ")}`}</span>
        </Badge>
    );
}

export default function GroupPage(p: GroupPageProps) {
    const { lang, sesi, g, owner, asisten, me } = p;
    const t = SIDE[lang];
    const ct = S[lang];
    const name = kelompokLabel(g.nomor, lang);
    const mine = owner === me.nim;
    // After the class only its own assistants and the full right may still pair or take a group (the server's rule).
    const bolehPegang = !p.ended || sesi.kendali === true;
    const pasangan = usePasangan(sesi.id);
    const riwayat = pasangan.list.filter((x) => x.kelompokId === g.id);
    const [ganti, setGanti] = useState(false);
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState<string | null>(null);
    const segarkan = () => {
        pasangan.reload();
        p.onChanged();
        p.nilai.reload();
    };

    /** Takes the group: free (klaim), or from an assistant who has not come (a change of pairing, logged with its reason). */
    async function pegang() {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string; pemilik?: string }>("/api/session/assignment", {
            sesiId: sesi.id,
            kelompokId: g.id,
            ...(owner
                ? { asistenNim: me.nim, alasan: "ubah", catatan: t.takeWhy(p.facts.owner ?? owner) }
                : { alasan: "klaim" }),
        }).catch(
            (e: { kode?: string }) =>
                ({ ok: false, kode: e.kode, pemilik: undefined }) as {
                    ok: boolean;
                    kode?: string;
                    pemilik?: string;
                },
        );
        setBusy(false);
        if (r.ok) setNote(t.taken(name, jamMenit(new Date(jamServer()))));
        else if (r.kode === "sudah_dipegang" && r.pemilik)
            window.Toast?.show(ct.ownedBy(namaAsisten(asisten.get(r.pemilik), r.pemilik)), "warn");
        else window.Toast?.show(pesan(ct, r.kode), "danger");
        segarkan();
    }

    const icon: Record<Part, ReactNode> = {
        blank: <CodeIcon aria-hidden="true" />,
        data: <WaveSineIcon aria-hidden="true" />,
        nilai: <ExamIcon aria-hidden="true" />,
        anggota: <UsersIcon aria-hidden="true" />,
    };
    const lens = ROOM[lang].lens;
    const say = p.says[p.part];
    return (
        <section className="gp" aria-labelledby="h-gp">
            <div className="gp__head">
                <div>
                    <h2 id="h-gp">
                        <span className="grp" style={{ "--g": `var(--group-${tampil(g.nomor)})` } as CSSProperties}>
                            <i />
                        </span>
                        {name}
                    </h2>
                    <p className="small">
                        {!owner ? t.free : mine ? t.heldYou : t.held(namaAsisten(asisten.get(owner), owner))}{" "}
                        <KlpBadge klp={g.klp} />
                    </p>
                </div>
                <button
                    type="button"
                    className="icon-btn icon-btn--sm side__close"
                    aria-label={ROOM[lang].closeGroup}
                    onClick={p.onClose}
                >
                    <XIcon aria-hidden="true" />
                </button>
                <div className="acts gp__acts">
                    {!p.ended && (
                        <button type="button" className="btn btn--small" onClick={p.onPov}>
                            <EyeIcon aria-hidden="true" />
                            {t.pov}
                        </button>
                    )}
                    {owner && p.bolehPasang && bolehPegang && (
                        <button type="button" className="btn btn--small" onClick={() => setGanti(true)}>
                            <SwapIcon aria-hidden="true" />
                            {t.swap}
                        </button>
                    )}
                    {!note && bolehPegang && (!owner || (p.facts.ownerAbsent && !mine && p.bolehPasang)) && (
                        <button
                            type="button"
                            className="btn btn--small btn--primary"
                            disabled={busy}
                            onClick={() => void pegang()}
                        >
                            <UserCheckIcon aria-hidden="true" />
                            {owner ? t.take : t.hold}
                        </button>
                    )}
                    {note && (
                        <span className="fixline" role="status">
                            <CheckIcon aria-hidden="true" />
                            {note}
                        </span>
                    )}
                </div>
                <div className="gp__tabs">
                    <Tabs
                        label={t.parts}
                        value={p.part}
                        onChange={(id) => p.onPart(id as Part)}
                        tabs={(["blank", "data", "nilai", "anggota"] as const).map((id) => ({
                            id,
                            label: lens[id],
                            icon: icon[id],
                            tone: p.says[id].tone === "warn" ? ("warn" as const) : undefined,
                        }))}
                    />
                </div>
            </div>
            <div className="gp__body" role="tabpanel" aria-label={lens[p.part]} data-part={p.part}>
                {p.part === "blank" ? (
                    <BlankPart {...p} say={say} />
                ) : p.part === "data" ? (
                    <DataPart {...p} mine={mine} />
                ) : p.part === "nilai" ? (
                    <NilaiPart
                        {...p}
                        mine={mine}
                        riwayat={riwayat.filter((x) => x.dari !== null) /* taking a free group changed nobody */}
                    />
                ) : (
                    <AnggotaPart {...p} say={say} />
                )}
            </div>
            {ganti && (
                <GantiAsisten
                    lang={lang}
                    sesiId={sesi.id}
                    g={g}
                    cur={owner}
                    riwayat={riwayat}
                    meNim={me.nim}
                    asisten={asisten}
                    mengajar={p.slot.data?.mengajar ?? []}
                    ended={p.ended}
                    onClose={() => setGanti(false)}
                    onDone={segarkan}
                />
            )}
        </section>
    );
}
