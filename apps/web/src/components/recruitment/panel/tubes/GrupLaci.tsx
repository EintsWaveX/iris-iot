/** One group: its members, its leader, and what can be changed about it. */
import { useState } from "react";
import { UserMinusIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import type {
    TubesBoard,
    TubesBoardCandidate,
    TubesBoardMember,
    TubesBoardTeam,
} from "../../../../lib/recruitment/tubes/api";
import Badge from "../../../ui/Badge";
import Confirm from "../../../ui/Confirm";
import Drawer from "../../../ui/Drawer";
import Field from "../../../ui/Field";
import { depan } from "../jadwal/bantu";
import SetelanDialog from "../SetelanDialog";
import { useKirim } from "./bantu";
import { TB } from "./tubesKata";
import Switch from "../../../ui/Switch";
import NumberRow from "../../../ui/NumberRow";

export function Ukuran({ lang, t }: { lang: Lang; t: TubesBoardTeam }) {
    const w = TB[lang];
    return t.problem ? <Badge tone="warn">{w.kelompok[t.problem](t.size)}</Badge> : <>{w.orang(t.size)}</>;
}

export default function GrupLaci({
    lang,
    b,
    t,
    bebas,
    refresh,
    tutup,
}: {
    lang: Lang;
    b: TubesBoard;
    t: TubesBoardTeam;
    bebas: TubesBoardCandidate[];
    refresh(): void;
    tutup(): void;
}) {
    const w = TB[lang],
        k = w.kelompok,
        can = b.rights.teams,
        { sibuk, tekan } = useKirim(lang, refresh);
    const [baru, setBaru] = useState(""),
        [buka, setBuka] = useState<"ubah" | "bubar" | null>(null);
    const atur = (op: string, isi: object = {}, ok?: string, undo?: () => void) =>
        tekan("tubes-team-admin", { op, teamId: t.id, ...isi }, ok, undo);
    const keluar = (m: TubesBoardMember) =>
        void atur(
            "remove",
            { candidateId: m.candidateId },
            k.dikeluarkan(depan(m.nama)),
            () => void atur("add", { candidateId: m.candidateId }),
        );
    const meja = b.tables.find((x) => x.slotId === t.table?.slotId)?.room;
    return (
        <Drawer
            open
            onClose={tutup}
            title={t.name}
            sub={<Ukuran lang={lang} t={t} />}
            lang={lang}
            foot={
                can && (
                    <span className="acts">
                        <button
                            type="button"
                            className="btn btn--text-danger"
                            disabled={sibuk}
                            onClick={() => setBuka("bubar")}
                        >
                            {k.bubarkan}
                        </button>
                        <button type="button" className="btn btn--primary" onClick={() => setBuka("ubah")}>
                            {k.ubah}
                        </button>
                    </span>
                )
            }
        >
            <div className="pan-nilrinci">
                <dl className="pan-dl">
                    <div>
                        <dt>{k.topik}</dt>
                        <dd>{b.topics.find((x) => x.id === t.topicId)?.title ?? w.tanpaTopik}</dd>
                    </div>
                    <div>
                        <dt>{k.mentor}</dt>
                        <dd>{t.mentor || "–"}</dd>
                    </div>
                    {meja && (
                        <div>
                            <dt>{k.meja}</dt>
                            <dd>{meja}</dd>
                        </div>
                    )}
                </dl>
                <h3>{k.anggota}</h3>
                <ul className="pan-baris">
                    {t.members.map((m) => (
                        <li key={m.candidateId}>
                            <span>
                                <b>{m.nama}</b>
                                <small>{m.leader ? `${m.nim} · ${k.pemimpin}` : m.nim}</small>
                            </span>
                            {can && !m.leader && (
                                <span className="acts">
                                    <button
                                        type="button"
                                        className="btn btn--small"
                                        disabled={sibuk}
                                        onClick={() => void atur("leader", { candidateId: m.candidateId })}
                                    >
                                        {k.jadikan}
                                    </button>
                                    <button
                                        type="button"
                                        className="icon-btn icon-btn--sm"
                                        disabled={sibuk}
                                        aria-label={k.keluarkan(m.nama)}
                                        title={k.keluarkan(depan(m.nama))}
                                        onClick={() => keluar(m)}
                                    >
                                        <UserMinusIcon aria-hidden="true" />
                                    </button>
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
                {can &&
                    (bebas.length ? (
                        <div className="grid gap-3 items-end tablet:grid-cols-[minmax(0,1fr)_auto]">
                            <Field label={k.tambah}>
                                <select value={baru} onChange={(e) => setBaru(e.target.value)}>
                                    <option value="">{k.pilih}</option>
                                    {bebas.map((c) => (
                                        <option key={c.id} value={c.id}>{`${c.nama} (${c.nim})`}</option>
                                    ))}
                                </select>
                            </Field>
                            <button
                                type="button"
                                className="btn"
                                disabled={!baru || sibuk}
                                onClick={() => void atur("add", { candidateId: Number(baru) }).then(() => setBaru(""))}
                            >
                                {k.tambahkan}
                            </button>
                        </div>
                    ) : (
                        <p className="small">{k.semuaSudah}</p>
                    ))}
            </div>
            {buka === "ubah" && <UbahGrup lang={lang} b={b} t={t} refresh={refresh} tutup={() => setBuka(null)} />}
            {buka === "bubar" && (
                <Confirm
                    lang={lang}
                    danger
                    title={k.bubarkanTanya(t.name)}
                    body={k.bubarkanIsi(t.size)}
                    no={w.batal}
                    yes={k.bubarkan}
                    busy={sibuk}
                    onNo={() => setBuka(null)}
                    onYes={() => void atur("disband").then((ok) => (ok ? tutup() : setBuka(null)))}
                />
            )}
        </Drawer>
    );
}

/** Name, mentor, topic and own size. Only what was changed here is sent, and not over a colleague's change of the same thing. */
function UbahGrup({
    lang,
    b,
    t,
    refresh,
    tutup,
}: {
    lang: Lang;
    b: TubesBoard;
    t: TubesBoardTeam;
    refresh(): void;
    tutup(): void;
}) {
    const w = TB[lang],
        k = w.kelompok,
        { kirim } = useKirim(lang, refresh);
    const kini = { name: t.name, mentor: t.mentor, topicId: t.topicId, size: t.target };
    const [awal] = useState(kini),
        [v, setV] = useState(kini);
    type Isian = keyof typeof kini;
    const ubah = (Object.keys(v) as Isian[]).filter((x) => v[x] !== awal[x] && v[x] !== kini[x]);
    async function simpan() {
        if (ubah.some((x) => kini[x] !== awal[x])) return w.galat.berubah!;
        const KIRIM: Record<Isian, [string, object]> = {
            name: ["tubes-team-admin", { op: "rename", name: v.name }],
            mentor: ["tubes-team-admin", { op: "mentor", mentor: v.mentor }],
            size: ["tubes-team-admin", { op: "size", size: v.size }],
            topicId: ["tubes-topic-set", { topicId: v.topicId }],
        };
        for (const x of ubah) {
            const galat = await kirim(KIRIM[x][0], { teamId: t.id, ...KIRIM[x][1] });
            if (galat) return galat;
        }
        return true;
    }
    return (
        <SetelanDialog lang={lang} title={k.ubah} kotor={ubah.length > 0} kirim={simpan} onClose={tutup}>
            <Field label={k.nama}>
                <input
                    value={v.name}
                    maxLength={40}
                    placeholder={awal.name}
                    onChange={(e) => setV({ ...v, name: e.target.value })}
                />
            </Field>
            <Field label={k.mentor} hint={k.mentorIsi}>
                <input value={v.mentor} maxLength={24} onChange={(e) => setV({ ...v, mentor: e.target.value })} />
            </Field>
            {b.rights.topics && (
                <Field label={k.topik} hint={k.topikIsi}>
                    <select
                        value={v.topicId ?? ""}
                        onChange={(e) => setV({ ...v, topicId: Number(e.target.value) || null })}
                    >
                        <option value="">{w.tanpaTopik}</option>
                        {b.topics.map((x) => (
                            <option key={x.id} value={x.id}>{`${x.title} (${w.dipakai(x.used, x.cap)})`}</option>
                        ))}
                    </select>
                </Field>
            )}
            <div className="pan-angka">
                <Switch
                    checked={v.size === null}
                    onChange={(on) => setV({ ...v, size: on ? null : (t.target ?? t.size) })}
                >
                    {k.umum(b.setting.teamMin, b.setting.teamMax)}
                </Switch>
                {v.size !== null && (
                    <NumberRow
                        lang={lang}
                        name={k.sendiri}
                        value={v.size}
                        min={1}
                        max={8}
                        fmt={w.orang}
                        onChange={(size) => setV({ ...v, size })}
                    />
                )}
            </div>
        </SetelanDialog>
    );
}
