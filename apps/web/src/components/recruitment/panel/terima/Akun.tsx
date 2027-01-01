/** The assistant accounts: made once everybody may know, celebrated, and what is left to do for them. */
import { useState, useEffect, useRef } from "react";
import {
    ArrowCounterClockwiseIcon,
    CheckIcon,
    ConfettiIcon,
    LockSimpleIcon,
    UserCheckIcon,
} from "@phosphor-icons/react";
import { href } from "../../../../lib/app";
import type { Lang } from "../../../../lib/kelas";
import { kategoriLabel } from "../../../../lib/labels";
import { SESI_HABIS } from "../../../../lib/signin";
import type {
    PnActivateResponse,
    PnAkun,
    PnListResponse,
    PnRiwayat,
    PnRow,
} from "../../../../lib/recruitment/terima-api";
import Badge from "../../../ui/Badge";
import Dialog from "../../../ui/Dialog";
import StateView from "../../../ui/StateView";
import Switch from "../../../ui/Switch";
import RollbackDialog, { ringkasPn } from "../rollback/RollbackDialog";
import { RB } from "../rollback/rollbackStrings";
import { diterima, jamWib, useKirim, type HalPn } from "./bantu";
import { DaftarKode } from "./Konfirmasi";
import { TK } from "./terimaKata";
import { Paged } from "../../../ui/Pager";
import gsap from "gsap";
import { calmMotion } from "../../../../lib/calm-motion";
import { burst, chime, makeShooter } from "../../reveal/fx";

/** The celebration when the accounts are made: a dark veil, the title rising, every code landing, confetti and a chime. No motion with reduced motion. */
function Rayakan({ lang, baru, onClose }: { lang: Lang; baru: PnAkun[]; onClose(): void }) {
    const t = TK[lang].akun;
    const root = useRef<HTMLDialogElement>(null),
        kanvas = useRef<HTMLCanvasElement>(null);
    // A modal dialog keeps the focus inside, gives it back afterwards and closes with Escape.
    useEffect(() => {
        root.current?.showModal();
    }, []);
    useEffect(() => {
        const timers: number[] = [];
        let hidup = true;
        const ctx = gsap.context(() => {
            if (calmMotion()) return;
            gsap.from(".pan-ray__isi > :is(h2, p)", {
                y: 28,
                opacity: 0,
                duration: 0.8,
                delay: 0.2,
                stagger: 0.2,
                ease: "expo.out",
            });
            gsap.from(".pan-ray li", {
                y: 22,
                opacity: 0,
                scale: 0.8,
                duration: 0.5,
                delay: 0.8,
                stagger: { each: 0.07, from: "random" },
                ease: "back.out(1.6)",
            });
        }, root);
        chime("terima");
        if (kanvas.current && !calmMotion())
            void makeShooter(kanvas.current).then((s) => {
                if (hidup) burst(s, "terima", timers);
            });
        return () => {
            hidup = false;
            timers.forEach((x) => window.clearTimeout(x));
            ctx.revert();
        };
    }, []);
    return (
        <dialog ref={root} className="pan-ray" aria-labelledby="pn-ray" onClose={onClose}>
            <canvas ref={kanvas} aria-hidden="true" />
            <div className="pan-ray__isi">
                <h2 id="pn-ray">{t.selamat}</h2>
                <p>{t.selamatIsi(baru.length)}</p>
                <Paged items={baru} id="rayakan" size={10} lang={lang}>
                    {(hal) => (
                        <ul>
                            {hal.map((b) => (
                                <li key={b.nim}>
                                    <b>{b.kode}</b>
                                    <span>{b.nama}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Paged>
                <button type="button" className="btn btn--primary btn--lg" onClick={() => root.current?.close()}>
                    {t.tutup}
                </button>
            </div>
        </dialog>
    );
}

const IKON: Record<PnRiwayat["apa"], typeof CheckIcon> = {
    kunci: LockSimpleIcon,
    akun: UserCheckIcon,
    batal: ArrowCounterClockwiseIcon,
};

/** The last question before the accounts are made: who becomes alumni in the same step, and who is kept. */
function ActivateDialog(props: {
    lang: Lang;
    d: PnListResponse;
    rows: PnRow[];
    busy: boolean;
    onNo(): void;
    onYes(leave: string[], stay: string[]): void;
}) {
    const { lang, d, rows, busy } = props,
        t = TK[lang].akun,
        a = t.alumni;
    const [stay, setStay] = useState(() => d.graduates.filter((g) => g.stay).map((g) => g.nim));
    const leaving = d.graduates.filter((g) => !stay.includes(g.nim)),
        emptied = leaving.flatMap((g) => (g.role ? [kategoriLabel(g.role, lang)] : [])),
        admins = [...d.admins, ...d.graduates.filter((g) => g.admin && stay.includes(g.nim)).map((g) => g.kode)];
    const undecided = d.chooseUntil ? rows.filter((r) => !r.chosen && !r.punya).length : 0,
        noAdmin = leaving.length > 0 && !admins.length;
    return (
        <Dialog
            open
            size={d.graduates.length ? "wide" : "default"}
            lang={lang}
            title={t.judul(rows.length)}
            sub={[t.isi, undecided > 0 && t.usulan(undecided)].filter(Boolean).join(" ")}
            onClose={props.onNo}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={props.onNo}>
                        {TK[lang].batal}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busy || noAdmin}
                        aria-busy={busy || undefined}
                        onClick={() =>
                            props.onYes(
                                leaving.map((g) => g.nim),
                                stay,
                            )
                        }
                    >
                        {t.aktifkan(rows.length)}
                    </button>
                </>
            }
        >
            {d.graduates.length > 0 && (
                <section className="grid gap-3" aria-labelledby="pn-alumni">
                    <h3 id="pn-alumni">{a.judul(leaving.length)}</h3>
                    <p className="small">{a.isi}</p>
                    {leaving.some((g) => g.me) && <p className="pan-catat">{a.kamu}</p>}
                    {leaving.length > 0 && (
                        <p role="status">
                            {emptied.length > 0 && `${a.jabatan(emptied.join(", "))} `}
                            {noAdmin ? <b className="text-danger">{a.tanpaAdmin}</b> : a.admin(admins.join(", "))}
                        </p>
                    )}
                    <ul className="pan-baris">
                        {d.graduates.map((g) => {
                            const heir = rows.find((r) => r.code === g.kode);
                            return (
                                <li key={g.nim} data-alumni={g.nim}>
                                    <span>
                                        <b className="mono">{g.kode}</b> {g.nama}
                                        {(g.role || heir) && (
                                            <small>
                                                {[g.role && kategoriLabel(g.role, lang), heir && a.kode(heir.nama)]
                                                    .filter(Boolean)
                                                    .join(" · ")}
                                            </small>
                                        )}
                                    </span>
                                    <Switch
                                        aria-label={a.tetapUntuk(g.nama)}
                                        disabled={!!heir}
                                        checked={stay.includes(g.nim)}
                                        onChange={(on) =>
                                            setStay((x) => (on ? [...x, g.nim] : x.filter((nim) => nim !== g.nim)))
                                        }
                                    >
                                        {a.tetap}
                                    </Switch>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            )}
        </Dialog>
    );
}

export default function Akun({ lang, d, boleh, refresh, buka }: HalPn) {
    const t = TK[lang].akun,
        k = TK[lang].konf,
        U = RB[lang].pnUndo,
        { sibuk, kirim } = useKirim(lang, refresh);
    const [tanya, setTanya] = useState(false),
        [batal, setBatal] = useState(false),
        [baru, setBaru] = useState<PnAkun[] | null>(null);
    const rows = diterima(d).filter((r) => r.hasil === "lolos"),
        belum = rows.filter((r) => !r.promotedNim),
        sudah = rows.filter((r) => r.promotedNim);
    async function aktifkan(leave: string[], stay: string[]) {
        const dilihat = belum.map((x) => x.id);
        // Alumni by their own press are signed out with the answer: told it worked, then the page says they are out.
        const out = d.graduates.some((g) => g.me && leave.includes(g.nim));
        const r = await kirim<PnActivateResponse>(
            "pn-activate",
            { dilihat, leave, stay },
            out ? t.baris.akun(dilihat.length) : undefined,
        );
        setTanya(false);
        if (r && !out) setBaru([...r.created, ...r.again]);
        if (r && out) window.dispatchEvent(new Event(SESI_HABIS));
    }
    const riwayat = d.riwayat.length > 0 && (
        <section className="card" aria-labelledby="pn-riwayat">
            <div className="card__head">
                <h3 id="pn-riwayat">{t.riwayat}</h3>
            </div>
            <Paged items={d.riwayat} id="terima-akun" size={10} lang={lang}>
                {(hal) => (
                    <ol className="pan-riwayat">
                        {hal.map((x) => {
                            const Ikon = IKON[x.apa];
                            return (
                                <li key={`${x.at}${x.apa}`} data-buruk={x.apa === "batal" || undefined}>
                                    <i aria-hidden="true">
                                        <Ikon />
                                    </i>
                                    <div>
                                        <b>{t.baris[x.apa](x.n)}</b>
                                        <span className="small">
                                            {x.by} · {jamWib(x.at, lang)}
                                        </span>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                )}
            </Paged>
        </section>
    );
    if (!d.diumumkan)
        return (
            <>
                <div className="pan-kosong">
                    {d.terkunci ? (
                        <StateView kind="empty" title={t.nanti} body={t.nantiIsi(jamWib(d.terkunci.revealAt, lang))} />
                    ) : (
                        <StateView
                            kind="empty"
                            title={t.dulu}
                            body={t.duluIsi}
                            action={
                                <button type="button" className="btn" onClick={() => buka("konfirmasi")}>
                                    {t.ke}
                                </button>
                            }
                        />
                    )}
                </div>
                {riwayat}
            </>
        );
    return (
        <>
            {!rows.length && (
                <div className="pan-kosong">
                    <StateView kind="empty" title={TK[lang].konf.nol} />
                </div>
            )}
            {d.latihan && !belum.length && <p className="small">{t.latihan}</p>}
            {belum.length > 0 && (
                <section className="card" aria-labelledby="pn-belum">
                    <div className="card__head">
                        <h3 id="pn-belum">{t.belum}</h3>
                        {/* Also after closing: nobody who was accepted is locked out of their account. */}
                        {d.boleh && (
                            <button
                                type="button"
                                className="btn btn--primary"
                                disabled={sibuk}
                                onClick={() => setTanya(true)}
                            >
                                {t.aktifkan(belum.length)}
                            </button>
                        )}
                    </div>
                    <DaftarKode lang={lang} rows={belum} />
                </section>
            )}
            {boleh && !sudah.length && (
                <div className="acts">
                    <button type="button" className="btn btn--text-danger" onClick={() => setBatal(true)}>
                        {k.buka}
                    </button>
                </div>
            )}
            <div className="grid gap-5 items-start grid-cols-[minmax(0,1fr)] desktop:grid-cols-[repeat(auto-fit,minmax(28rem,1fr))]">
                {sudah.length > 0 && (
                    <div className="grid gap-5">
                        <section className="card" aria-labelledby="pn-sudah">
                            <div className="card__head">
                                <h3 id="pn-sudah">{t.sudah}</h3>
                                <Badge tone="ok">{sudah.length}</Badge>
                            </div>
                            <DaftarKode lang={lang} rows={sudah} />
                            <div className="acts">
                                <button
                                    type="button"
                                    className="btn"
                                    onClick={() =>
                                        setBaru(sudah.map((r) => ({ nim: r.nim, nama: r.nama, kode: r.code! })))
                                    }
                                >
                                    <ConfettiIcon aria-hidden="true" />
                                    {t.rayakan}
                                </button>
                                {boleh && (
                                    <button
                                        type="button"
                                        className="btn btn--text-danger"
                                        onClick={() => setBatal(true)}
                                    >
                                        {U.button}
                                    </button>
                                )}
                            </div>
                        </section>
                        {!belum.length && (
                            <section className="card" aria-labelledby="pn-berikut">
                                <div className="card__head">
                                    <h3 id="pn-berikut">{t.berikut}</h3>
                                    <a className="btn btn--small" href={href(lang, "/team")}>
                                        {t.tim}
                                    </a>
                                </div>
                                <ul className="grid gap-2 m-0 pl-5 list-disc max-w-[80ch]">
                                    <li>{t.divisi}</li>
                                    <li>{t.masuk}</li>
                                </ul>
                            </section>
                        )}
                    </div>
                )}
                {riwayat}
            </div>
            {tanya && (
                <ActivateDialog
                    lang={lang}
                    d={d}
                    rows={belum}
                    busy={sibuk}
                    onNo={() => setTanya(false)}
                    onYes={(leave, stay) => void aktifkan(leave, stay)}
                />
            )}
            <RollbackDialog
                open={batal}
                onOpenChange={setBatal}
                lang={lang}
                aksi="pn-undo"
                body={{}}
                title={sudah.length ? U.title : k.bukaJudul}
                intro={sudah.length ? U.intro : k.bukaUmum}
                kata={U.kata}
                jalankan={sudah.length ? U.run : k.buka}
                selesai={sudah.length ? U.done : k.dibuka}
                ringkas={ringkasPn}
                bolehPaksa
                onDone={refresh}
            />
            {baru && <Rayakan lang={lang} baru={baru} onClose={() => setBaru(null)} />}
        </>
    );
}
