/** One room of a test night: what it is doing, and its Persiapan, Konsol and Judge. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftIcon, GearIcon, TrashIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { isFail, recPost } from "../../../../../lib/recruitment/client";
import { tanggalWib } from "../../../../../lib/recruitment/gates";
import { roomView } from "../../../../../lib/recruitment/exam/room";
import {
    CADANGAN_HIDUP_MS,
    CADANGAN_MS,
    useCadanganRuang,
    useJamRuang,
    useRecRoom,
    useRecRoomLog,
    useRuangLangsung,
} from "../../../../../lib/recruitment/exam/room-client";
import Badge from "../../../../ui/Badge";
import Confirm from "../../../../ui/Confirm";
import StateView from "../../../../ui/StateView";
import { tgl } from "../../../waktu";
import Judge from "../konsol/Judge";
import Konsol from "../konsol/Konsol";
import { KabarMaster } from "../konsol/Master";
import Panggilan from "../konsol/Panggilan";
import { TS } from "../tesStrings";
import AturRuang from "./AturRuang";
import Persiapan from "./Persiapan";
import { keadaan, type Orang } from "./bantu";

/**
 * Turns a burst of calls into few. The first call after a quiet
 * spell runs at once, so a lone message is as quick as before; calls that come
 * while the window is open are folded into ONE run when it closes (so the
 * latest message is never lost), and that run opens the next window. A steady
 * stream therefore runs at most once per `ms`. Pure apart from the timers.
 */
export function coalesce(run: () => void, ms: number): { call: () => void; cancel: () => void } {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let pending = false;
    const close = () => {
        if (pending) {
            pending = false;
            timer = setTimeout(close, ms);
            run();
        } else {
            timer = null;
        }
    };
    return {
        call() {
            if (timer) {
                pending = true;
                return;
            }
            timer = setTimeout(close, ms);
            run();
        },
        cancel() {
            if (timer) clearTimeout(timer);
            timer = null;
            pending = false;
        },
    };
}

const wib = (iso: string) => tanggalWib(new Date(iso));

export default function RuangHal({
    lang,
    id,
    b,
    people,
    bagian,
    onNilai,
    kembali,
}: {
    lang: Lang;
    id: number;
    b: string | null;
    people: Orang[];
    bagian(b?: string, ganti?: boolean): void;
    onNilai?(): void;
    kembali(): void;
}) {
    const t = TS[lang],
        r = t.ruang;
    const room = useRecRoom(id, true);
    const log = useRecRoomLog(id, true);
    const now = useJamRuang(true);
    const refresh = useCallback(() => {
        room.refresh();
        log.refresh();
    }, [room, log]);
    // A busy room sends many messages and each means a full reload: at most one per 600 ms, the last one always.
    const terbaru = useRef(refresh);
    terbaru.current = refresh;
    const beruntun = useMemo(() => coalesce(() => terbaru.current(), 600), []);
    useEffect(() => () => beruntun.cancel(), [beruntun]);
    const live = useRuangLangsung(id, true, beruntun.call, refresh);
    useCadanganRuang(refresh, true, live.status === "live" ? CADANGAN_HIDUP_MS : CADANGAN_MS);
    const [atur, setAtur] = useState(b === "atur");
    const [hapus, setHapus] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    // Where the room opens without a part in the address; decided once, so a room somebody opens does not turn the page.
    const mulaiDi = useRef<"persiapan" | "konsol" | null>(null);
    const v = room.data;
    const [kursi, setKursi] = useState<number | null>(null);
    // The Master's page says it is alive every 20 s, whichever part of it is open; a minute without one makes it stale.
    const master = v?.me.isMaster ?? false;
    useEffect(() => {
        if (!master) return;
        const ping = () => void recPost("room-master", { id, act: "ping" });
        ping();
        const i = setInterval(ping, 20_000);
        return () => clearInterval(i);
    }, [master, id]);

    const balik = (
        <button type="button" className="btn btn--small" onClick={kembali}>
            <ArrowLeftIcon aria-hidden="true" />
            {r.kembali}
        </button>
    );
    if (!v)
        return (
            <div className="v2">
                <div className="pan-uji">
                    {room.updatedAt !== null ? (
                        <StateView kind="empty" title={r.hilang} body={r.hilangIsi} action={balik} />
                    ) : room.errors < 2 ? (
                        <StateView kind="loading" title={t.memuat} />
                    ) : (
                        <StateView kind="error" title={t.gagalMuat} body={t.gagalMuatIsi} action={balik} />
                    )}
                </div>
            </div>
        );

    const kini = roomView(v.state, now),
        k = keadaan(lang, kini.view, kini.part),
        slot = v.room.slot;
    const selesai = kini.view === "finished",
        bolehAtur = v.me.canSetup && !selesai;
    mulaiDi.current ??= kini.view === "setup" ? "persiapan" : "konsol";
    const ada = ["persiapan", "konsol", ...(v.state.runs.livecode && v.me.canJudge ? ["judge"] : [])] as (
        "persiapan" | "konsol" | "judge"
    )[];
    const buka = ada.find((x) => x === b) ?? mulaiDi.current;

    async function buang() {
        setSibuk(true);
        const x = await recPost<{ ok: true }>("room-delete", { id });
        setSibuk(false);
        setHapus(false);
        // Somebody else deleted it first: gone is gone.
        if (isFail(x) && x.kode !== "tidak_ditemukan")
            return window.Toast?.show(x.kode === "ruang_ada_jawaban" ? r.adaJawaban : r.gagalHapus, "danger");
        window.Toast?.show(r.dihapus, "ok");
        kembali();
    }
    return (
        <div className="v2">
            <div className="pan-uji">
                <div className="pan-ruang">
                    {balik}
                    <div className="pan-ruang__nama">
                        <h3>{v.room.title}</h3>
                        <Badge tone={k.tone}>{k.teks}</Badge>
                        {v.room.rehearsal && <Badge tone="muted">{t.latihan.judul}</Badge>}
                        <p className="small">
                            {slot &&
                                `${tgl(wib(slot.startsAt).tanggal, lang)}, ${t.jam(wib(slot.startsAt).jam, wib(slot.endsAt).jam)} · `}
                            {r.kursi(v.seats.length)}
                        </p>
                    </div>
                    <div className="seg pan-bagi" role="group" aria-label={r.tabs}>
                        {ada.map((x) => (
                            <button
                                key={x}
                                type="button"
                                aria-pressed={x === buka}
                                onClick={() => {
                                    setKursi(null);
                                    bagian(x);
                                }}
                            >
                                {r.tab[x]}
                            </button>
                        ))}
                    </div>
                    <div className="acts">
                        {bolehAtur && (
                            <button type="button" className="btn btn--small" onClick={() => setAtur(true)}>
                                <GearIcon aria-hidden="true" />
                                {t.atur.judul}
                            </button>
                        )}
                        {v.me.canSetup && (
                            <button
                                type="button"
                                className="icon-btn"
                                aria-label={r.hapus}
                                title={r.hapus}
                                onClick={() => setHapus(true)}
                            >
                                <TrashIcon aria-hidden="true" />
                            </button>
                        )}
                    </div>
                </div>
                {live.status !== "live" && !selesai && (
                    <p className={live.status === "putus" ? "gbanner gbanner--warn" : "small"} role="status">
                        {live.status === "putus" ? r.putus : r.mati}
                    </p>
                )}
                {/* The console shows these itself, beside the clock. */}
                {buka !== "konsol" && !selesai && (
                    <>
                        {master && <KabarMaster lang={lang} v={v} refresh={refresh} />}
                        <Panggilan
                            lang={lang}
                            v={v}
                            log={log.data?.log ?? []}
                            now={now}
                            refresh={refresh}
                            onPilih={(c) => {
                                setKursi(c);
                                bagian("konsol");
                            }}
                        />
                    </>
                )}
                {buka === "persiapan" && (
                    <Persiapan
                        lang={lang}
                        v={v}
                        atur={bolehAtur ? () => setAtur(true) : undefined}
                        konsol={() => bagian("konsol")}
                    />
                )}
                {buka === "konsol" && (
                    <Konsol
                        lang={lang}
                        v={v}
                        now={now}
                        hadir={live.hadir}
                        live={live.status}
                        kemajuan={live.kemajuan}
                        log={log.data?.log ?? []}
                        refresh={refresh}
                        awal={kursi}
                        onNilai={onNilai}
                    />
                )}
                {buka === "judge" && <Judge lang={lang} id={id} selesai={selesai} />}
            </div>
            {atur && bolehAtur && (
                <AturRuang
                    lang={lang}
                    v={v}
                    people={people}
                    refresh={refresh}
                    onClose={() => {
                        setAtur(false);
                        if (b === "atur") bagian(undefined, true);
                    }}
                />
            )}
            {hapus && (
                <Confirm
                    lang={lang}
                    danger
                    busy={sibuk}
                    title={r.tanyaHapus(v.room.title)}
                    body={(v.room.rehearsal ? r.hapusLatihan : r.hapusSlot)(v.seats.length)}
                    no={t.batal}
                    yes={r.hapusBtn}
                    onNo={() => setHapus(false)}
                    onYes={() => void buang()}
                />
            )}
        </div>
    );
}
