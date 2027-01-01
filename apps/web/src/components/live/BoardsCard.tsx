/** Sambungkan Papan (mockup 05-live): every board of the module on this laptop, what it is doing, and the one thing to press next. The Konsol's
 *  sheet shows the same rows for a group the asisten holds. */
import { useEffect, useState } from "react";
import {
    ArrowClockwiseIcon,
    ClockIcon,
    PlugsConnectedIcon,
    PlugsIcon,
    UploadSimpleIcon,
    UsbIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import { jamServer } from "../../lib/jam";
import type { Lang } from "../../lib/kelas";
import type { BoardRole } from "../../lib/serial-lines";
import Badge from "../v2/Badge";
import Dialog from "../v2/Dialog";
import { PP } from "./boardStrings";
import { LV } from "./liveStrings";
import UploadSheet from "./UploadSheet";
import type { Boards, Papan } from "./useBoards";
import { serialSupported } from "./useSerialBoard";
import { UP, uploadError } from "./uploadStrings";

/** Whether this browser reads boards; null until known. */
export function useSerialAda(): boolean | null {
    const [ada, setAda] = useState<boolean | null>(null);
    useEffect(() => setAda(serialSupported()), []);
    return ada;
}

/** What to say, and Hubungkan's words, while the board is not on this laptop (the Konsol: what the group's laptop last sent). */
interface Jauh {
    tone?: string;
    teks: string;
    hubung: string;
}

function BoardRow({
    lang,
    modul,
    x,
    jauh,
    onUnggah,
}: {
    lang: Lang;
    modul: number;
    x: Papan;
    jauh?: Jauh;
    onUnggah: () => void;
}) {
    const t = PP[lang];
    const l = LV[lang];
    const { b, up } = x;
    const [ulang, setUlang] = useState("");
    const gagal = up.state.stage === "error";
    const buka = b.status === "open";
    const putus = b.status === "busy" || b.status === "writing" || b.status === "lost" || b.status === "error";
    const [tone, teks] = up.busy
        ? ["warn", t.run(up.state)]
        : gagal
          ? ["danger", t.failRow]
          : buka
            ? ["ok", ulang || (modul === 1 ? `${t.on} · ${b.synced ? t.synced : t.waitTime}` : t.on)]
            : b.status === "busy"
              ? ["warn", t.busy(modul)]
              : b.status === "writing"
                ? ["warn", uploadError(lang, "port_baris_lain")]
                : putus
                  ? ["danger", l.status[b.status]]
                  : jauh
                    ? [jauh.tone, jauh.teks]
                    : [undefined, x.optional ? l.optional : l.status.idle];
    return (
        <li className="ws__board" data-tone={tone}>
            <span className="dot" />
            <span>
                <b>{l.board(x.role)}</b>
                <span className="small">{teks}</span>
            </span>
            <span className="acts">
                {up.busy || gagal ? (
                    <button
                        type="button"
                        className={`btn btn--small${gagal ? " btn--primary" : ""}`}
                        aria-haspopup="dialog"
                        onClick={onUnggah}
                    >
                        {gagal ? t.seeFail : t.seeRun}
                    </button>
                ) : (
                    <>
                        {!buka && (
                            <button
                                type="button"
                                className="btn btn--small btn--primary"
                                onClick={() => void b.connect()}
                            >
                                <PlugsConnectedIcon aria-hidden="true" />
                                {jauh && !putus ? jauh.hubung : l.connect}
                            </button>
                        )}
                        <button type="button" className="btn btn--small" aria-haspopup="dialog" onClick={onUnggah}>
                            <UploadSimpleIcon aria-hidden="true" />
                            {UP[lang].upload}
                        </button>
                        {buka && modul === 1 && (
                            <button type="button" className="btn btn--small" onClick={() => void b.sendTime()}>
                                <ClockIcon aria-hidden="true" />
                                {t.sendTime}
                            </button>
                        )}
                        {buka && (
                            <>
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    onClick={() => {
                                        void b.reset();
                                        setUlang(
                                            t.restarted(
                                                modul,
                                                new Date(jamServer() + 7 * 3_600_000).toISOString().slice(11, 16),
                                            ),
                                        );
                                        window.setTimeout(() => setUlang(""), 6000);
                                    }}
                                >
                                    <ArrowClockwiseIcon aria-hidden="true" />
                                    {t.restart}
                                </button>
                                <button
                                    type="button"
                                    className="btn btn--small btn--ghost"
                                    onClick={() => void b.close()}
                                >
                                    <PlugsIcon aria-hidden="true" />
                                    {t.disconnect}
                                </button>
                            </>
                        )}
                    </>
                )}
            </span>
        </li>
    );
}

/** The rows with their upload sheet. `jauh` for a board that is not on this laptop. */
export function BoardRows({
    lang,
    modul,
    nomor,
    boards,
    groups,
    jauh,
}: {
    lang: Lang;
    modul: number;
    nomor: number;
    boards: Boards;
    groups?: number[];
    jauh?: (slot: number) => Jauh;
}) {
    const [unggah, setUnggah] = useState<number | null>(null);
    const x = unggah === null ? null : boards.papan[unggah];
    return (
        <>
            <ul className="ws__boards" data-n={boards.papan.length}>
                {boards.papan.map((p) => (
                    <BoardRow
                        key={p.slot}
                        lang={lang}
                        modul={modul}
                        x={p}
                        jauh={jauh?.(p.slot)}
                        onUnggah={() => {
                            if (p.up.state.stage === "done") p.up.clear();
                            setUnggah(p.slot);
                        }}
                    />
                ))}
            </ul>
            {x && (
                <UploadSheet
                    lang={lang}
                    modul={modul}
                    nomor={nomor}
                    x={x}
                    settings={boards.settings}
                    groups={groups}
                    onClose={() => setUnggah(null)}
                />
            )}
        </>
    );
}

export default function BoardsCard({
    lang,
    modul,
    nomor,
    boards,
    groups,
}: {
    lang: Lang;
    modul: number;
    nomor: number;
    boards: Boards;
    groups?: number[];
}) {
    const t = PP[lang];
    const l = LV[lang];
    const ada = useSerialAda();
    const [cara, setCara] = useState(false);
    const { papan, terkirim } = boards;
    const sibuk = papan.find((x) => x.up.busy);
    const kurang = papan.filter((x) => !x.optional && x.b.status !== "open").length;
    const [tone, status] =
        ada === false
            ? (["warn", t.noBrowser] as const)
            : sibuk
              ? (["warn", t.uploading(l.board((sibuk.up.state.role as BoardRole) ?? sibuk.untuk))] as const)
              : papan.some((x) => x.up.state.stage === "error")
                ? (["danger", t.failed] as const)
                : kurang
                  ? (["warn", l.notConnected(kurang)] as const)
                  : (["ok", t.allOn] as const);
    return (
        <section className="card pp" aria-labelledby="h-pp">
            <div className="pp__head">
                <h2 id="h-pp">{l.ports}</h2>
                <Badge tone={tone}>{status}</Badge>
                {ada !== false && (
                    <button
                        type="button"
                        className="btn btn--small btn--ghost"
                        aria-haspopup="dialog"
                        onClick={() => setCara(true)}
                    >
                        <UsbIcon aria-hidden="true" />
                        {l.howConnect}
                    </button>
                )}
            </div>
            {ada === false ? (
                <p className="pp__none">
                    <WarningIcon aria-hidden="true" />
                    {l.unsupported}
                </p>
            ) : (
                <>
                    <BoardRows lang={lang} modul={modul} nomor={nomor} boards={boards} groups={groups} />
                    <p className="small" role={terkirim.kind === "idle" ? undefined : "status"}>
                        {terkirim.kind === "sent"
                            ? l.uploadSent(terkirim.n)
                            : terkirim.kind === "noSession"
                              ? l.uploadNoSession
                              : terkirim.kind === "offline"
                                ? l.uploadOffline
                                : l.portsHint}
                    </p>
                </>
            )}
            <Dialog
                open={cara}
                onClose={() => setCara(false)}
                title={l.howConnect}
                sub={t.howSub}
                lang={lang}
                actions={
                    <button type="button" className="btn btn--primary" onClick={() => setCara(false)}>
                        {t.gotIt}
                    </button>
                }
            >
                <ol className="howto">
                    {[l.step1, l.step2(modul), l.step3].map((s) => (
                        <li key={s}>{s}</li>
                    ))}
                </ol>
            </Dialog>
        </section>
    );
}
