/** Changing an assistant's code: when they may ask for it, and the requests of Asisten and CaAs in one list. */

// ===== Imports =====
import { useState } from "react";
import { jamServer } from "../../../../lib/clock";
import { KODE_RE, REASON_MAX } from "../../../../lib/recruitment/admission/admission";
import type { CodeList, CodeWish } from "../../../../lib/recruitment/admission/api";
import { useCodeList } from "../../../../lib/recruitment/admission/client";
import { isFail, recPost, ubahSetelan } from "../../../../lib/recruitment/client";
import { CODE_WINDOW_OFF, checkCodeWindow, TOLD_DAYS, type CodeWindow } from "../../../../lib/team/assistant-code";
import { isianWib } from "../../../../lib/tp/tp";
import CodeChoices from "../../../team/CodeChoices";
import DateInput from "../../../ui/DateInput";
import Field from "../../../ui/Field";
import { Paged } from "../../../ui/Pager";
import NumberRow from "../../../ui/NumberRow";
import Switch from "../../../ui/Switch";
import { bilang } from "../jadwal/bantu";
import SetelanDialog from "../SetelanDialog";
import { bisaKode, diterima, jamWib, pesanPn, useKirim, type HalPn } from "./bantu";
import { TK } from "./terimaKata";

// ===== Types =====
interface Request {
    key: string;
    nama: string;
    now: string;
    wishes: CodeWish[];
    /** Of whoever looks: somebody else decides */
    mine?: boolean;
    /** What gives them a code, and what refuses them all */
    give(code: string): [string, object];
    refuse(reason: string): [string, object];
}

interface DialogProps {
    lang: HalPn["lang"];
    onDone(): void;
    onClose(): void;
}

// ===== Component =====
export default function Requests({ lang, d, boleh, refresh }: HalPn) {
    const t = TK[lang].ganti;
    const q = useCodeList();
    const again = () => (q.refresh(), refresh());
    const { sibuk, kirim } = useKirim(lang, again);
    const [open, setOpen] = useState<"window" | "set" | Request | null>(null);
    if (!q.data)
        return (
            <section className="card" aria-busy={!q.errors || undefined}>
                <h3>{t.judul}</h3>
                {q.errors > 0 && (
                    <p className="ed__row" role="alert">
                        {t.gagal}
                        <button type="button" className="btn btn--small" onClick={q.refresh}>
                            {TK[lang].coba}
                        </button>
                    </p>
                )}
            </section>
        );
    const { window: w, people } = q.data;
    const settable = people.filter((p) => !p.fixed);
    const time = (iso: string | null) => (iso ? jamWib(iso, lang) : "");
    /** For a CaAs: whether a code they asked for can be had, as the server sees it on their own page. */
    const state = (kode: string, id: number): CodeWish["state"] =>
        d.taken.some((x) => x.kode === kode && !x.pergi) ||
        diterima(d).some((r) => r.id !== id && r.saved && r.code === kode)
            ? "taken"
            : d.taken.some((x) => x.kode === kode)
              ? "graduate"
              : "free";
    const requests: Request[] = [
        ...people
            .filter((p) => p.wanted.length)
            .map((p) => {
                const shown = { nim: p.nim, dari: p.kode, wanted: p.wanted.map((x) => x.kode) };
                return {
                    ...{ key: p.nim, nama: p.nama, now: t.sekarang(t.siapa, p.kode), wishes: p.wanted, mine: p.mine },
                    give: (code: string): [string, object] => ["code-decide", { ...shown, code }],
                    refuse: (reason: string): [string, object] => ["code-decide", { ...shown, reason }],
                };
            }),
        ...diterima(d)
            .filter((r) => boleh && bisaKode(r) && !r.refused && !r.chosen && r.wanted.length)
            // One of them is theirs already: answered.
            .filter((r) => !(r.saved && r.wanted.includes(r.code ?? "")))
            .map((r) => ({
                ...{ key: `c${r.id}`, nama: r.nama, now: t.sekarang("CaAs", r.code ?? "–") },
                wishes: r.wanted.map((kode) => ({ kode, state: state(kode, r.id) })),
                give: (code: string): [string, object] => [
                    "pn-codes",
                    { items: [{ id: r.id, code, dari: r.saved ? r.code : null }] },
                ],
                refuse: (reason: string): [string, object] => ["pn-refuse", { id: r.id, reason }],
            })),
    ];
    async function closeNow() {
        const closes = new Date(jamServer()).toISOString();
        // Not open yet: without a start it stays closed, and no end before its start is left behind.
        const r = await ubahSetelan("codeWindow", (now) =>
            w.state === "open"
                ? { ...CODE_WINDOW_OFF, ...now, closes }
                : { ...CODE_WINDOW_OFF, oddOnly: w.oddOnly, toldDays: w.toldDays },
        );
        q.refresh();
        bilang(isFail(r) ? pesanPn(r.kode, lang) : t.tertutup, isFail(r) ? "danger" : "ok");
    }
    const props = { lang, onDone: again, onClose: () => setOpen(null) };
    return (
        <>
            <section className="card" aria-labelledby="pn-ganti">
                <div className="card__head">
                    <div>
                        <h3 id="pn-ganti">{t.judul}</h3>
                        <p className="small" data-window={w.state}>
                            {t.keadaan[w.state](time(w.opens), time(w.closes))}
                        </p>
                    </div>
                    {d.boleh && (
                        <div className="acts">
                            {w.state !== "closed" && (
                                <button type="button" className="btn btn--small" onClick={() => void closeNow()}>
                                    {t.tutup}
                                </button>
                            )}
                            <button type="button" className="btn btn--small" onClick={() => setOpen("window")}>
                                {t.atur}
                            </button>
                            {settable.length > 0 && (
                                <button type="button" className="btn btn--small" onClick={() => setOpen("set")}>
                                    {t.tetapkan}
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </section>
            {requests.length > 0 && (
                <section className="card" aria-labelledby="pn-minta">
                    <h3 id="pn-minta">{t.daftar}</h3>
                    <p className="small">{t.daftarIsi}</p>
                    <Paged items={requests} id="minta-kode" size={10} lang={lang}>
                        {(page) => (
                            <ul className="pan-pnkodes">
                                {page.map((r) => (
                                    <li key={r.key} data-request={r.key}>
                                        <span className="grid gap-0.5 flex-1 min-w-40">
                                            <b>{r.nama}</b>
                                            <span className="small">{r.now}</span>
                                        </span>
                                        <CodeChoices
                                            lang={lang}
                                            wishes={r.wishes}
                                            disabled={sibuk || !!r.mine}
                                            label={(kode) => t.beri(r.nama, kode)}
                                            onPick={(kode) => void kirim(...r.give(kode), t.diberi(r.nama, kode))}
                                        />
                                        {r.mine ? (
                                            <span className="small">{t.sendiri}</span>
                                        ) : (
                                            <button
                                                type="button"
                                                className="btn btn--small"
                                                aria-label={t.tolakUntuk(r.nama)}
                                                onClick={() => setOpen(r)}
                                            >
                                                {t.tolak}
                                            </button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Paged>
                </section>
            )}
            {open === "window" && <WindowDialog {...props} start={w} />}
            {open === "set" && <SetDialog {...props} people={settable} />}
            {open && typeof open === "object" && <RefuseDialog {...props} request={open} />}
        </>
    );
}

// ===== Sub-Components =====
/** When an Asisten may ask. */
function WindowDialog({ lang, start, onDone, onClose }: DialogProps & { start: CodeWindow }) {
    const t = TK[lang].ganti;
    const [first] = useState({
        opens: start.opens ? isianWib(start.opens) : "",
        closes: start.closes ? isianWib(start.closes) : "",
        oddOnly: start.oddOnly,
        toldDays: start.toldDays,
    });
    const [form, setForm] = useState(first);
    async function save() {
        const iso = (v: string) => (v ? `${v}:00+07:00` : null);
        const value = checkCodeWindow({ ...form, opens: iso(form.opens), closes: iso(form.closes) });
        if (!value) return t.waktuSalah;
        const r = await ubahSetelan("codeWindow", () => value);
        if (isFail(r)) return pesanPn(r.kode, lang);
        onDone();
        bilang(t.tersimpan);
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={t.judul}
            sub={t.aturIsi}
            kotor={JSON.stringify(form) !== JSON.stringify(first)}
            kirim={save}
            onClose={onClose}
        >
            <Field label={t.dibuka}>
                <DateInput
                    type="datetime-local"
                    value={form.opens}
                    onChange={(opens) => setForm((x) => ({ ...x, opens }))}
                />
            </Field>
            <Field label={t.ditutup} hint={t.ditutupIsi}>
                <DateInput
                    type="datetime-local"
                    value={form.closes}
                    onChange={(closes) => setForm((x) => ({ ...x, closes }))}
                />
            </Field>
            <div className="pan-angka">
                <div className="ed__row">
                    <Switch checked={form.oddOnly} onChange={(oddOnly) => setForm((x) => ({ ...x, oddOnly }))}>
                        {t.ganjil}
                    </Switch>
                </div>
            </div>
            <p className="small">{t.ganjilIsi}</p>
            <NumberRow
                lang={lang}
                name={t.kabar}
                {...TOLD_DAYS}
                value={form.toldDays}
                unit={t.hari}
                step={5}
                onChange={(toldDays) => setForm((x) => ({ ...x, toldDays }))}
            />
        </SetelanDialog>
    );
}

/** A fixed code for any Asisten, whether they asked or not. */
function SetDialog({ lang, people, onDone, onClose }: DialogProps & { people: CodeList["people"] }) {
    const t = TK[lang].ganti;
    const sorted = [...people].sort((a, b) => a.nama.localeCompare(b.nama));
    const [nim, setNim] = useState(sorted[0]!.nim);
    const [code, setCode] = useState("");
    async function save() {
        const p = people.find((x) => x.nim === nim);
        if (!p || !KODE_RE.test(code)) return t.format;
        const r = await recPost<{ ok: true }>("code-decide", {
            nim,
            dari: p.kode,
            wanted: p.wanted.map((x) => x.kode),
            code,
        });
        onDone();
        if (isFail(r)) return r.kode === "kode_bermasalah" ? t.dipakai : pesanPn(r.kode, lang);
        bilang(t.diberi(p.nama, code));
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={t.tetapkan}
            sub={t.tetapkanIsi}
            kotor={!!code}
            selalu
            kirim={save}
            onClose={onClose}
        >
            <Field label={t.siapa}>
                <select value={nim} onChange={(e) => setNim(e.target.value)}>
                    {sorted.map((p) => (
                        <option key={p.nim} value={p.nim}>
                            {p.nama} ({p.kode})
                        </option>
                    ))}
                </select>
            </Field>
            <Field label={t.kode}>
                <input
                    className="mono"
                    maxLength={3}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                />
            </Field>
        </SetelanDialog>
    );
}

function RefuseDialog({ lang, request, onDone, onClose }: DialogProps & { request: Request }) {
    const t = TK[lang].ganti;
    const [reason, setReason] = useState("");
    async function save() {
        if (!reason.trim()) return `${t.alasan}?`;
        const r = await recPost<{ ok: true }>(...request.refuse(reason.trim()));
        onDone();
        if (isFail(r)) return pesanPn(r.kode, lang);
        bilang(t.ditolak(request.nama));
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={t.tolakUntuk(request.nama)}
            sub={t.tolakIsi}
            kotor={!!reason}
            selalu
            simpan={t.tolak}
            kirim={save}
            onClose={onClose}
        >
            <Field label={t.alasan}>
                <input maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
        </SetelanDialog>
    );
}
