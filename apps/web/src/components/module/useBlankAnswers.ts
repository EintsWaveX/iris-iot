/**
 * A group's answers to one sketch's blanks: read, followed live, checked by the server and sent again after the network was
 * gone. An answer being typed is never replaced: a saved one lands only on a blank without focus and without an unchecked edit.
 */
import { useEffect, useRef, useState } from "react";
import { useSessionNow } from "../../lib/app";
import { jaringanValid, type Jaringan } from "../../lib/hunt/network";
import type { Lang } from "../../lib/language";
import { dengar } from "../../lib/live/broadcast";
import { useAliranAtauTopik } from "../../lib/live/session-room";
import { soalKodePrefix } from "../../lib/module/blanks";
import { SALAH_UNTUK_BANTUAN1 } from "../../lib/module/journal-code";
import { C } from "./codeStrings";

// ===== Types =====

export type CodeMode = "now" | "done" | "asisten";

type Saved = Record<
    string,
    {
        isi: string;
        benar: boolean;
        saya?: boolean;
        oleh?: string | null;
        asisten?: boolean;
        salah?: number;
        pada?: string;
        kenapa?: string;
        bantuan?: string;
        bantuanKe?: number;
        bantuanJawaban?: string;
    }
>;

export interface BlankState {
    isi: string;
    benar: boolean;
    /** A groupmate's correct answer (read only for this student). */
    teman: boolean;
    kenapa?: string;
    /** The hint its wrong tries opened (1 to 3), and from the third the
     *  group's answer (api/_lib/module/active-code.ts bantuanUntuk). */
    bantuan?: string;
    bantuanKe?: number;
    bantuanJawaban?: string;
    salah: number;
    oleh?: string | null;
    pada?: string;
    checking: boolean;
    checkedIsi?: string;
}

// ===== Helpers =====

export function toast(msg: string, tone: "ok" | "warn" | "danger") {
    window.Toast?.show(msg, tone);
}

// ===== Hook =====

export function useBlankAnswers({
    lang,
    mode,
    modul,
    berkas,
    bahasa,
    nomors,
    wakil,
    onRight,
}: {
    lang: Lang;
    mode: CodeMode;
    modul: number;
    /** The sketch's slug */
    berkas: string;
    /** The sketch's language track */
    bahasa: "id" | "en";
    /** The numbers of its blanks */
    nomors: number[];
    /** Lihat Sebagai Praktikan: the group an Asisten acts for (own = full control) */
    wakil?: { nomor: number; own: boolean };
    /** My answer to this blank was right */
    onRight(nomor: number): void;
}) {
    const t = C[lang];
    const [state, setState] = useState<Record<number, BlankState>>(() =>
        Object.fromEntries(nomors.map((n) => [n, { isi: "", benar: false, teman: false, salah: 0, checking: false }])),
    );
    const stateRef = useRef(state);
    stateRef.current = state;
    const [loaded, setLoaded] = useState(mode === "asisten");
    const [lockedReason, setLockedReason] = useState<"masuk" | "sesiBerubah" | "terkunci" | null>(null);
    const locked = lockedReason !== null;
    // Module 4: the network the sketch is for, from the group's draft answer
    const [jaringanDraft, setJaringanDraft] = useState<Jaringan | null>(null);
    const [grup, setGrup] = useState<number | null>(null);
    const [flash, setFlash] = useState<number[]>([]);
    const [lastPeer, setLastPeer] = useState<{
        nomor: number;
        oleh: string | null;
        asisten?: boolean;
    } | null>(null);
    const fokus = useRef<number | null>(null);
    const mounted = useRef(true);
    const flashTimer = useRef<number | undefined>(undefined);

    const readOnly = mode !== "now" || locked || (wakil !== undefined && !wakil.own);

    /** Merges the group's saved answers, never over a blank being typed in;
     *  tries, hints and who filled it always follow. */
    function terapkanDraft(saved: Saved, tandai = false) {
        const next = { ...stateRef.current };
        const berubah: number[] = [];
        let peer: { nomor: number; oleh: string | null; asisten?: boolean } | null = null;
        let ubah = false;
        for (const [k, e] of Object.entries(saved ?? {})) {
            const nomor = Number(k);
            const lokal = next[nomor];
            if (!lokal) continue;
            const meta = {
                salah: e.salah ?? lokal.salah,
                bantuan: e.bantuan,
                bantuanKe: e.bantuanKe,
                bantuanJawaban: e.bantuanJawaban,
                oleh: e.oleh ?? null,
                pada: e.pada,
            };
            if (tandai && meta.bantuanKe && meta.bantuanKe > (lokal.bantuanKe ?? 0))
                toast(t.hintOpened(nomor, meta.bantuanKe), "warn");
            const editLokal = lokal.isi !== "" && lokal.isi !== (lokal.checkedIsi ?? "");
            if (fokus.current === nomor || editLokal || lokal.checking) {
                next[nomor] = {
                    ...lokal,
                    salah: meta.salah,
                    ...(meta.bantuanKe
                        ? {
                              bantuan: meta.bantuan,
                              bantuanKe: meta.bantuanKe,
                              bantuanJawaban: meta.bantuanJawaban,
                          }
                        : {}),
                };
                ubah = true;
                continue;
            }
            const teman = e.benar && e.saya === false;
            const sama = lokal.isi === e.isi && lokal.benar === e.benar && lokal.teman === teman;
            next[nomor] = {
                ...lokal,
                ...meta,
                isi: e.isi,
                benar: e.benar,
                teman,
                checkedIsi: e.isi,
                kenapa: e.benar ? (e.kenapa ?? lokal.kenapa) : undefined,
            };
            ubah = true;
            if (sama) continue;
            berubah.push(nomor);
            if (tandai && teman) peer = { nomor, oleh: e.oleh ?? null, asisten: e.asisten };
        }
        if (!ubah) return;
        stateRef.current = next;
        setState(next);
        if (peer) setLastPeer(peer);
        if (tandai && berubah.length) {
            setFlash(berubah);
            window.clearTimeout(flashTimer.current);
            flashTimer.current = window.setTimeout(() => mounted.current && setFlash([]), 1400);
        }
    }

    function onFail(kode: string | undefined) {
        if (kode === "sesi_berganti") {
            setLockedReason("sesiBerubah");
        } else if (kode === "modul_terkunci") setLockedReason("terkunci");
        else if (kode === "belum_masuk" || kode === "peran_salah") setLockedReason("masuk");
    }

    const draftUrl = `/api/modul/draft?modul=${modul}&berkas=${berkas}&lang=${lang}${wakil ? `&kelompok=${wakil.nomor}` : ""}`;

    async function muatUlang() {
        try {
            const d = await fetch(draftUrl).then((r) => r.json());
            if (!mounted.current) return;
            if (d.ok) {
                terapkanDraft(d.jawaban as Saved, true);
                if (jaringanValid(d.jaringan)) setJaringanDraft(d.jaringan);
            } else onFail(d.kode);
        } catch {
            // The next tick tries again.
        }
    }

    // The group's answers, once, then on a poll while the session runs.
    useEffect(() => {
        mounted.current = true;
        if (mode === "asisten") return;
        fetch(draftUrl)
            .then((r) => r.json())
            .then((d) => {
                if (!mounted.current) return;
                if (!d.ok) {
                    onFail(d.kode);
                    if (!d.kode || d.kode === "kelompok_tidak_diketahui") setLockedReason("masuk");
                    return;
                }
                terapkanDraft(d.jawaban as Saved);
                if (jaringanValid(d.jaringan)) setJaringanDraft(d.jaringan);
                const n = d.nomorKelompok;
                if (typeof n === "number") setGrup(n);
            })
            .catch(() => mounted.current && setLockedReason("masuk"))
            .finally(() => mounted.current && setLoaded(true));
        return () => {
            mounted.current = false;
        };
    }, [modul, berkas, mode]);

    useEffect(() => {
        if (mode !== "now" || !loaded || locked) return;
        // A new code version shows at once.
        return dengar(["jurnal"], () => void muatUlang());
    }, [mode, loaded, locked, modul, berkas]);

    // A groupmate's answer: from the session room, which
    // brings only this group's (the topics stand in while it is down). A wrong
    // try lands in place from the message; a right one, or the try that opens
    // the written hint, asks for the draft, which carries the explanation and
    // the hint the room never does.
    const sesiNow = useSessionNow(mode === "now");
    useAliranAtauTopik(
        { ruang: "sesi", sesiId: sesiNow.data?.id ?? null },
        ["jawaban"],
        ["jawaban"],
        (m) => {
            const d =
                m?.j === "jawaban"
                    ? (m.d as {
                          soal?: string;
                          isi?: string;
                          benar?: boolean;
                          salah?: number;
                          olehNama?: string;
                          pada?: string;
                      } | null)
                    : null;
            const nomor = Number(d?.soal?.split(".").pop());
            if (!d || d.benar || (d.salah ?? 0) >= SALAH_UNTUK_BANTUAN1 || !Number.isInteger(nomor))
                return void muatUlang();
            terapkanDraft(
                {
                    [nomor]: {
                        isi: d.isi ?? "",
                        benar: false,
                        oleh: d.olehNama ?? null,
                        salah: d.salah,
                        pada: d.pada,
                    },
                },
                true,
            );
        },
        mode === "now" && loaded && !locked,
        null,
        // A check on another file of the module changes nothing here.
        (m) => {
            const soal = (m.d as { soal?: unknown } | null)?.soal;
            return typeof soal !== "string" || soal.startsWith(soalKodePrefix(modul, berkas));
        },
    );

    async function check(nomor: number) {
        if (readOnly) return;
        const e = stateRef.current[nomor];
        if (!e || e.checking || e.teman) return;
        const isi = e.isi;
        if (isi.trim() === "" || isi === e.checkedIsi) return;
        setState((s) => ({ ...s, [nomor]: { ...s[nomor], checking: true } }));
        try {
            const d = await fetch("/api/modul/cek", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    modul,
                    berkas,
                    nomor,
                    jawaban: isi,
                    bahasa: bahasa,
                    lang,
                    ...(wakil ? { kelompok: wakil.nomor } : {}),
                }),
            }).then((r) => r.json());
            if (!d.ok) {
                // Not a verdict (an expired sign-in, a rejected request): the blank
                // stays unchecked rather than being marked wrong.
                onFail(d.kode);
                setState((s) => ({ ...s, [nomor]: { ...s[nomor], checking: false } }));
                return;
            }
            const sebelum = stateRef.current[nomor];
            if (!d.benar && d.bantuanKe && d.bantuanKe > (sebelum?.bantuanKe ?? 0))
                toast(t.hintOpened(nomor, d.bantuanKe), "warn");
            setState((s) => ({
                ...s,
                [nomor]: {
                    ...s[nomor],
                    checking: false,
                    benar: Boolean(d.benar),
                    teman: false,
                    kenapa: d.kenapa,
                    salah: typeof d.salah === "number" ? d.salah : s[nomor].salah,
                    ...(d.benar
                        ? { bantuan: undefined, bantuanKe: undefined, bantuanJawaban: undefined }
                        : d.bantuanKe
                          ? { bantuan: d.bantuan, bantuanKe: d.bantuanKe, bantuanJawaban: d.bantuanJawaban }
                          : {}),
                    checkedIsi: isi,
                },
            }));
            if (d.benar) {
                setLastPeer(null);
                onRight(nomor);
            }
        } catch {
            setState((s) => ({ ...s, [nomor]: { ...s[nomor], checking: false } }));
            // The first request after "online" can still fail; offline, the listener below sends it again.
            if (navigator.onLine) setTimeout(() => mounted.current && void checkRef.current(nomor), 3000);
        }
    }

    // Back online: send every answer typed while the network was gone (the
    // state keeps them; a failed send left them unchecked).
    const checkRef = useRef(check);
    checkRef.current = check;
    useEffect(() => {
        const on = () => {
            for (const [n, e] of Object.entries(stateRef.current))
                if (e && e.isi.trim() && e.isi !== e.checkedIsi && !e.teman) void checkRef.current(Number(n));
        };
        window.addEventListener("online", on);
        return () => window.removeEventListener("online", on);
    }, []);

    return {
        state,
        stateRef,
        setState,
        loaded,
        lockedReason,
        readOnly,
        jaringanDraft,
        grup,
        flash,
        lastPeer,
        fokus,
        check,
    };
}
