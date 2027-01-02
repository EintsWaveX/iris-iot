/** Starting a session, for a slot, a makeup and a TOT alike: the server's answers (the lab check, a session already there) and the questions they need. */
import { useState, type ReactNode } from "react";
import { HttpError, postJson } from "../../../lib/app";
import type { Lang } from "../../../lib/language";
import { modulLabel } from "../../../lib/labels";
import { bolehParalel } from "../../../lib/session/parallel";
import Dialog from "../../ui/Dialog";
import type { SesiBerjalan } from "../PilihSesi";
import StartCheck, { type BelumSiap } from "../StartCheck";
import { pesan, type Strings } from "../strings";
import { HV } from "./homeV2Strings";

interface MulaiBody {
    /** A slot of a date, a makeup draft, or neither for a new makeup; `tot` from the Mode TOT page. */
    jenis?: "susulan" | "tot";
    sesiId?: number;
    tanggal?: string;
    slot?: number;
    modul: number;
    kelas?: string;
    durasiMenit: number;
}

interface Jawaban {
    ok: boolean;
    kode?: string;
    ditugaskan?: number;
    apDiantre?: boolean | null;
    sesiLama?: { id: number; status: string; bisaDilanjutkan: boolean } | null;
    cek?: BelumSiap["cek"];
    serverId?: number | null;
    sesi?: { id: number };
}

export function useMulai({
    t,
    lang,
    berjalan,
    onStarted,
    onRefused,
}: {
    t: Strings;
    lang: Lang;
    berjalan: SesiBerjalan[];
    onStarted: (id?: number) => void;
    /** Something the page did not know: read again. */ onRefused?: () => void;
}): {
    busy: boolean;
    mulai: (b: MulaiBody) => void;
    tanya: ReactNode;
} {
    const v = HV[lang];
    const [busy, setBusy] = useState(false);
    const [badan, setBadan] = useState<MulaiBody | null>(null);
    const [akhiri, setAkhiri] = useState(false);
    const [belum, setBelum] = useState<BelumSiap | null>(null);
    const [lama, setLama] = useState<number | null>(null);
    const gagal = (kode?: string) => window.Toast?.show(pesan(t, kode), "danger");

    async function kirim(b: MulaiBody, paksa?: string) {
        setBusy(true);
        // Every Module 4 session may run the hunt; its hotspot waits for Mulai Perburuan.
        const x = await postJson<Jawaban>("/api/session", {
            ...b,
            butuhAp: b.modul === 4,
            paksa,
        }).catch((e): Jawaban => ({ ok: false, kode: e instanceof HttpError ? e.kode : undefined }));
        setBusy(false);
        if (x.kode === "belum_siap" && x.cek) return setBelum({ cek: x.cek, serverId: x.serverId ?? null });
        setBelum(null);
        if (x.ok) {
            window.Toast?.show(x.ditugaskan ? t.startedAssign(x.ditugaskan) : t.started, "ok");
            if (x.apDiantre === false) window.Toast?.show(t.apNotQueued, "warn", { duration: 12_000 });
            return onStarted(x.sesi?.id);
        }
        if (x.kode === "sudah_ada" && x.sesiLama?.status === "berjalan") {
            window.Toast?.show(t.alreadyRunning, "info");
            return onStarted(x.sesiLama.id);
        }
        if (x.kode === "sudah_ada" && x.sesiLama?.bisaDilanjutkan) return setLama(x.sesiLama.id);
        gagal(x.kode);
        onRefused?.();
    }

    async function lanjutkan() {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/lanjutkan", {
            sesiId: lama,
        }).catch((e) => ({ ok: false, kode: e instanceof HttpError ? e.kode : undefined }));
        setBusy(false);
        if (!r.ok) return gagal(r.kode);
        setLama(null);
        window.Toast?.show(t.resumed, "ok");
        onStarted(lama!);
    }

    return {
        busy,
        mulai: (b) => {
            setBadan(b);
            if (berjalan.length && !bolehParalel({ jenis: b.jenis ?? "reguler", modul: b.modul }, berjalan))
                setAkhiri(true);
            else void kirim(b);
        },
        tanya: (
            <>
                <StartCheck
                    data={belum}
                    modul={badan?.modul ?? 1}
                    tot={badan?.jenis === "tot"}
                    lang={lang}
                    busy={busy}
                    onClose={() => setBelum(null)}
                    onRecheck={() => void kirim(badan!)}
                    onForce={(alasan) => void kirim(badan!, alasan)}
                />
                <Dialog
                    open={akhiri}
                    onClose={() => setAkhiri(false)}
                    title={v.endsTitle}
                    lang={lang}
                    actions={
                        <>
                            <button type="button" className="btn" onClick={() => setAkhiri(false)}>
                                {v.cancel}
                            </button>
                            <button
                                type="button"
                                className="btn btn--danger"
                                onClick={() => (setAkhiri(false), void kirim(badan!))}
                            >
                                {v.endsGo}
                            </button>
                        </>
                    }
                >
                    <p>{v.ends(berjalan.map((s) => `${modulLabel(s.modul, lang)} · ${s.mulai}`).join(", "))}</p>
                </Dialog>
                <Dialog
                    open={lama !== null}
                    onClose={() => setLama(null)}
                    title={v.resumeTitle}
                    lang={lang}
                    actions={
                        <>
                            <button type="button" className="btn" onClick={() => setLama(null)}>
                                {v.cancel}
                            </button>
                            <button
                                type="button"
                                className="btn btn--primary"
                                disabled={busy}
                                onClick={() => void lanjutkan()}
                            >
                                {t.resume}
                            </button>
                        </>
                    }
                >
                    <p>{lama !== null && t.resumeBody(lama)}</p>
                </Dialog>
            </>
        ),
    };
}
