/**
 * Everything about one CaAs in one drawer (mockup 14 Kandidat; v1 had a review sheet and two more drawers): Berkas, Rincian and Tahapan, and in front
 * of them Cutting when it was opened from there.
 * What is typed here saves itself; closing, or going to the next CaAs, first waits for it. When a save fails the drawer stays and says so.
 */
import { useEffect, useRef, useState } from "react";
import { CaretLeftIcon, CaretRightIcon, CheckIcon, XIcon } from "@phosphor-icons/react";
import { useTahanPergi } from "../../../../lib/belum-simpan";
import type { Lang } from "../../../../lib/kelas";
import { isFail, recPost, useRecCandidate, type RecFail } from "../../../../lib/recruitment/client";
import { useDocRules } from "../../../../lib/recruitment/doc-rules";
import type {
    BerkasFile,
    CandidateRow,
    DocKind,
    DocVerdict,
    ProposeRequest,
    ProposeResponse,
    RecRights,
    ReviewRequestS2,
    ReviewResponse,
    CandidateDetailResponse,
} from "../../../../lib/recruitment/types";
import BelumDisimpan from "../../../schedule/BelumDisimpan";
import Badge from "../../../ui/Badge";
import Drawer from "../../../ui/Drawer";
import StateView from "../../../ui/StateView";
import Tabs from "../../../ui/Tabs";
import { REC } from "../../recruitmentStrings";
import { S2 } from "../../s2Strings";
import { saat, tgl } from "../../waktu";
import { CS } from "../cutting/cutStrings";
import { NADA_USUL, Pilihan } from "../cutting/CutTabel";
import { CW } from "../cutting/cutWhyStrings";
import LaciCutting, { type CutLaci } from "../cutting/LaciCutting";
import { antreOf, KS, NADA } from "../kandidat/kandidatStrings";
import LaciBerkas from "./LaciBerkas";
import LaciRincian from "./LaciRincian";
import MintaPerbaikan from "./MintaPerbaikan";
import { LACI } from "./laciStrings";
import { useUnggah } from "./UnggahBerkas";
import { useSimpan } from "./useSimpan";
import { Paged } from "../../../ui/Pager";

/** The drawer's Tahapan: what happened to this CaAs so far, oldest first. A result stands here only once it was announced. */
function LaciRiwayat({ lang, d }: { lang: Lang; d: CandidateDetailResponse }) {
    const t = LACI[lang].riwayat;
    return (
        <>
            <Paged items={d.riwayat} id="caas-riwayat" size={10} lang={lang}>
                {(hal) => (
                    <ol className="pan-riwayat">
                        {hal.map((x, i) => {
                            const buruk = x.apa === "alpa" || x.apa === "gagal",
                                apa = x.judul ?? (x.stage ? REC[lang].stage[x.stage] : "");
                            return (
                                <li key={i} data-buruk={buruk ? "" : undefined}>
                                    <i aria-hidden="true">{buruk ? <XIcon /> : <CheckIcon />}</i>
                                    <div>
                                        <b>{t[x.apa](apa)}</b>
                                        {/* An absence is known by its day only. */}
                                        <span className="small">
                                            {[x.at.length > 10 ? saat(x.at, lang) : tgl(x.at, lang), x.by]
                                                .filter(Boolean)
                                                .join(" · ")}
                                        </span>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                )}
            </Paged>
            <p className="small">{t.bantu}</p>
        </>
    );
}

type Bagian = "cutting" | "berkas" | "rincian" | "tahapan";
const angka = (n: number | null, lang: Lang) => (n === null ? "" : String(n).replace(".", lang === "id" ? "," : "."));

export default function CaasLaci({
    lang,
    id,
    antrean,
    rights,
    canAdd,
    cut,
    onPindah,
    onTutup,
    onUbah,
}: {
    lang: Lang;
    id: number;
    /** Those waiting for a decision, in list order */
    antrean: CandidateRow[];
    rights: RecRights;
    canAdd: boolean;
    /** Opened from a Cutting board. */
    cut?: CutLaci;
    onPindah(id: number): void;
    onTutup(): void;
    /** Something changed that the list shows. */
    onUbah(): void;
}) {
    const t = LACI[lang];
    const rules = useDocRules();
    const rinci = useRecCandidate(rights.candidates ? id : null);
    const d = rinci.data?.candidate.id === id ? rinci.data : null,
        c = d?.candidate ?? null;
    const [bagian, setBagian] = useState<Bagian>(
        cut ? "cutting" : rights.documents && antrean.some((x) => x.id === id) ? "berkas" : "rincian",
    );
    const [minta, setMinta] = useState(false);
    const [pesan, setPesan] = useState("");
    useEffect(() => setPesan(""), [id]);
    const [sibuk, setSibuk] = useState(false);
    const segar = () => {
        rinci.refresh();
        onUbah();
    };

    /* ---------- what saves itself ---------- */
    const jawab = (r: { ok: true } | RecFail) => {
        if (isFail(r)) window.Toast?.show(r.kode === "offline" ? t.putus : t.gagal, "danger");
        else onUbah();
        return !isFail(r);
    };
    const ipk = useSimpan({
        kunci: c?.id ?? null,
        awal: angka(c?.ipk ?? null, lang),
        async kirim(teks) {
            const v = teks.trim().replace(",", "."),
                n = v === "" ? null : Number(v),
                buruk = n !== null && !(n >= 0 && n <= 4);
            return buruk
                ? "salah"
                : jawab(
                      await recPost<{ ok: true }>("candidate-meta", {
                          id,
                          ipk: n === null ? null : Math.round(n * 100) / 100,
                      }),
                  );
        },
    });
    const catatan = useSimpan({
        kunci: c?.id ?? null,
        awal: c?.panitiaNote ?? "",
        async kirim(note, dari) {
            const r = await recPost<{ ok: true }>("candidate-note", { id, note, dari });
            return isFail(r) && r.kode === "berubah" ? { kini: String(r.note ?? "") } : jawab(r);
        },
    });
    const skor = useSimpan({
        kunci: c?.id ?? null,
        awal: c?.berkasScore == null ? "" : String(c.berkasScore),
        async kirim(teks) {
            const v = teks.trim(),
                buruk = v !== "" && !(/^\d{1,3}$/.test(v) && Number(v) <= 100);
            return buruk
                ? "salah"
                : jawab(
                      await recPost<ReviewResponse>("review", {
                          id,
                          decision: "mark",
                          score: v === "" ? null : Number(v),
                      }),
                  );
        },
    });
    const usulan = useSimpan({
        kunci: cut ? id : null,
        awal: cut?.row.note ?? "",
        async kirim(note, dari) {
            if (!cut) return true;
            const r = await recPost<ProposeResponse>("propose", {
                stage: cut.stage,
                items: [{ id, note, dari }],
            } satisfies ProposeRequest);
            if (isFail(r) && r.kode === "berubah") return { kini: String(r.note ?? "") };
            if (isFail(r) && r.kode === "terkunci") window.Toast?.show(CS[lang].noteLocked, "danger");
            return isFail(r) && r.kode === "terkunci" ? false : jawab(r);
        },
    });
    const kotor = ipk.kotor || catatan.kotor || skor.kotor || usulan.kotor;
    useTahanPergi(kotor);

    /* ---------- the marks ---------- */
    const [tanda, setTanda] = useState<Partial<Record<DocKind, DocVerdict | null>>>({});
    useEffect(() => setTanda({}), [id]);
    const vonis = (f: BerkasFile) => (f.kind in tanda ? tanda[f.kind]! : f.verdict);
    // In the order they were pressed; a decision waits for them.
    const jalan = useRef<Promise<void>>(Promise.resolve());
    const dilihat = (files: BerkasFile[]) => Object.fromEntries(files.map((f) => [f.kind, f.uploadedAt]));
    const tolak = (r: RecFail) => {
        window.Toast?.show(
            r.kode === "berubah"
                ? t.berkas.digantiTadi
                : r.kode === "berkas_kurang"
                  ? t.berkas.belumLengkap
                  : r.kode === "terkunci"
                    ? t.berkas.terkunci
                    : r.kode === "offline"
                      ? t.putus
                      : t.gagal,
            "danger",
        );
        segar();
    };
    const tandai = (f: BerkasFile, v: DocVerdict | null) => {
        setTanda((s) => ({ ...s, [f.kind]: v }));
        jalan.current = jalan.current.then(async () => {
            const r = await recPost<ReviewResponse>("review", {
                id,
                decision: "mark",
                files: { [f.kind]: v },
                seen: dilihat([f]),
            } satisfies ReviewRequestS2);
            if (isFail(r)) tolak(r);
            else
                rinci.ubah((x) =>
                    x?.candidate.id === id
                        ? {
                              ...x,
                              documents:
                                  x.documents?.map((y) => (y.kind === f.kind ? { ...y, verdict: v } : y)) ?? null,
                          }
                        : x,
                );
            // Unless it was pressed again meanwhile, the list now speaks for itself.
            setTanda((s) => {
                if (s[f.kind] !== v) return s;
                const { [f.kind]: _, ...sisa } = s;
                return sisa;
            });
        });
    };

    /* ---------- leaving ---------- */
    const [tanya, setTanya] = useState<{ ke(): void; sibuk: boolean } | null>(null);
    async function pergi(ke: () => void) {
        const ok = await Promise.all([ipk.simpan(), catatan.simpan(), skor.simpan(), usulan.simpan()]);
        if (ok.every(Boolean)) {
            setTanya(null);
            return ke();
        }
        // A wrong number or a colleague's text is settled at its own box; a question here would lead nowhere.
        const macet = usulan.macet()
            ? "cutting"
            : ipk.macet() || catatan.macet()
              ? "rincian"
              : skor.macet()
                ? "berkas"
                : null;
        setTanya(macet ? null : { ke, sibuk: false });
        if (macet) setBagian(macet);
    }
    const tahan = () => {
        if (unggah.kirim) window.Toast?.show(t.unggah.tunggu, "warn");
        if (mati) return true;
        if (!kotor) return false;
        void pergi(onTutup);
        return true;
    };

    /* ---------- the decision ---------- */
    const files = d?.documents ?? [];
    const di = antrean.findIndex((x) => x.id === id);
    const kurang = rules.required.filter((k) => !files.some((f) => f.kind === k));
    // A document Atur Berkas took off the list has no row to change its mark on.
    const ditandai = files.filter(
        (f) => vonis(f) === "fix" && (rules.required.includes(f.kind) || rules.optional.includes(f.kind)),
    );
    const boleh = rights.documents && rights.approve && !!c && ["applied", "revision", "approved"].includes(c.status);
    const unggah = useUnggah({ lang, id, rules, terkunci: d?.berkasLocked, onUbah: segar });
    /** A decision or a file is on its way: nobody leaves before it is known how it went. */
    const mati = sibuk || unggah.kirim !== null;

    async function putus(decision: "approve" | "revision" | "withdraw", note?: string): Promise<boolean> {
        setSibuk(true);
        await jalan.current;
        const r = await recPost<ReviewResponse>("review", {
            id,
            decision,
            note,
            seen: dilihat(files),
        } satisfies ReviewRequestS2);
        setSibuk(false);
        if (isFail(r)) tolak(r);
        else segar();
        return !isFail(r);
    }
    /** After a decision: the next one waiting, else the drawer has done its work. From a Cutting board it stays with this one. */
    function lanjut(pesan: string) {
        if (cut) return void window.Toast?.show(pesan, "ok");
        const nx = antrean[di + 1] ?? antrean.find((x) => x.id !== id);
        window.Toast?.show(nx ? `${pesan} ${t.berkas.berikutnya(nx.nama)}` : pesan, "ok");
        void pergi(() => (nx ? onPindah(nx.id) : onTutup()));
    }

    /* ---------- walking the list ---------- */
    /** Back, where this one stands, and on. */
    const langkah = (daftar: { id: number }[], i: number, teks: string) => (
        <span className="pan-antre">
            <button
                type="button"
                className="icon-btn icon-btn--sm"
                aria-label={t.berkas.sebelum}
                disabled={mati || i <= 0}
                onClick={() => void pergi(() => onPindah(daftar[i - 1].id))}
            >
                <CaretLeftIcon aria-hidden="true" />
            </button>
            <span className="small">{teks}</span>
            <button
                type="button"
                className="icon-btn icon-btn--sm"
                aria-label={t.berkas.sesudah}
                disabled={mati || i === daftar.length - 1}
                onClick={() => void pergi(() => onPindah(daftar[i + 1].id))}
            >
                <CaretRightIcon aria-hidden="true" />
            </button>
        </span>
    );
    const ci = cut ? cut.list.findIndex((x) => x.id === id) : -1;
    const tombol = useRef<(e: KeyboardEvent) => void>(() => {});
    tombol.current = (e) => {
        // The tabs use the arrows too, a letter typed in a box is a letter, and a question on top is answered first.
        if (
            !cut ||
            mati ||
            e.defaultPrevented ||
            e.ctrlKey ||
            e.metaKey ||
            e.altKey ||
            (e.target as Element).closest?.("input, textarea, select") ||
            document.querySelectorAll("dialog[open]").length > 1
        )
            return;
        const ke =
            cut.list[
                ci + (e.key === "j" || e.key === "ArrowRight" ? 1 : e.key === "k" || e.key === "ArrowLeft" ? -1 : NaN)
            ];
        if (ke) void pergi(() => onPindah(ke.id));
    };
    useEffect(() => {
        const on = (e: KeyboardEvent) => tombol.current(e);
        window.addEventListener("keydown", on);
        return () => window.removeEventListener("keydown", on);
    }, []);

    const nama = c?.nama ?? cut?.row.nama ?? antrean[di]?.nama ?? "…";
    const alasan = kurang.length
        ? t.berkas.kurang(kurang.map(unggah.nama).join(", "))
        : ditandai.length
          ? t.berkas.masihFix(ditandai.map((f) => unggah.nama(f.kind)).join(", "))
          : null;
    const kaki = bagian === "berkas" && boleh && c && d && (
        <>
            {di >= 0 ? (
                langkah(antrean, di, t.berkas.antre(di + 1, antrean.length))
            ) : (
                <span className="small">
                    {c.status === "approved" && c.reviewedAt
                        ? t.berkas.disetujui([c.reviewedBy, saat(c.reviewedAt, lang)].filter(Boolean).join(", "))
                        : REC[lang].status[c.status]}
                </span>
            )}
            <span className="acts">
                {d.berkasLocked ? (
                    <span className="small">{t.berkas.terkunci}</span>
                ) : (
                    c.status !== "approved" && alasan && <span className="small">{alasan}</span>
                )}
                {c.status === "approved"
                    ? !d.berkasLocked && (
                          <button
                              type="button"
                              className="btn"
                              disabled={mati}
                              onClick={async () =>
                                  (await putus("withdraw")) && window.Toast?.show(t.berkas.dibatalkan, "ok")
                              }
                          >
                              {t.berkas.batalkan}
                          </button>
                      )
                    : !d.berkasLocked && (
                          <button type="button" className="btn" disabled={mati} onClick={() => setMinta(true)}>
                              {t.berkas.minta}
                          </button>
                      )}
                {c.status !== "approved" && (
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={mati || !!alasan}
                        aria-busy={sibuk || undefined}
                        onClick={async () => (await putus("approve")) && lanjut(t.berkas.terverifikasi(c.nama))}
                    >
                        {t.berkas.setujui}
                    </button>
                )}
            </span>
        </>
    );
    const kakiCut = cut && (
        <>
            {langkah(cut.list, ci, CW[lang].pos(ci + 1, cut.list.length))}
            <span className="acts">
                {cut.bisa ? (
                    <Pilihan lang={lang} r={cut.row} onUsul={cut.onUsul} />
                ) : (
                    <>
                        {cut.row.locked && <span className="small">{CW[lang].lockedHint}</span>}
                        {cut.row.proposal ? (
                            <Badge tone={NADA_USUL[cut.row.proposal]}>{S2[lang].cut.reason[cut.row.proposal]}</Badge>
                        ) : (
                            <span className="small">{S2[lang].cut.noProposal}</span>
                        )}
                    </>
                )}
            </span>
        </>
    );
    const tabs = (["cutting", "berkas", "rincian", "tahapan"] as const).filter((x) =>
        x === "cutting" ? cut : rights.candidates && (x !== "berkas" || rights.documents),
    );

    return (
        <>
            <Drawer
                open
                onClose={onTutup}
                tahan={tahan}
                lang={lang}
                title={nama}
                sub={
                    cut
                        ? [cut.row.kode, CW[lang].sub(cut.row.nim, cut.rank, cut.total)].filter(Boolean).join(" · ")
                        : c && (
                              <>
                                  {[
                                      c.kode,
                                      c.nim,
                                      c.kelas,
                                      c.angkatan && t.angkatan(c.angkatan),
                                      REC[lang].stageShort[c.stage],
                                      c.revisions > 0 && t.revisi(c.revisions),
                                  ]
                                      .filter(Boolean)
                                      .join(" · ")}{" "}
                                  <Badge tone={NADA[antreOf(c)]}>{KS[lang].q[antreOf(c)]}</Badge>
                              </>
                          )
                }
                tabs={
                    <div className="pan-laci__tab">
                        <Tabs
                            label={nama}
                            tabs={tabs.map((x) => ({ id: x, label: x === "cutting" ? CS[lang].tab : t.tab[x] }))}
                            value={bagian}
                            onChange={(x) => setBagian(x as Bagian)}
                        />
                    </div>
                }
                foot={(bagian === "berkas" && !d?.berkasLocked && kaki) || kakiCut || kaki || undefined}
            >
                <div className="pan-laci" data-b={bagian}>
                    {cut && bagian === "cutting" ? (
                        <LaciCutting
                            lang={lang}
                            cut={cut}
                            usulan={usulan}
                            rollback={rights.cuttingLock}
                            onBerkas={rights.documents && rights.candidates ? () => setBagian("berkas") : undefined}
                            pergi={(ke) => void pergi(ke)}
                            onUbah={onUbah}
                        />
                    ) : !d ? (
                        rinci.errors > 0 ? (
                            <StateView
                                kind="error"
                                title={t.gagalMuat}
                                body={t.putusMuat}
                                action={
                                    <button type="button" className="btn" onClick={rinci.refresh}>
                                        {t.coba}
                                    </button>
                                }
                            />
                        ) : (
                            <StateView
                                kind={rinci.updatedAt ? "empty" : "loading"}
                                title={rinci.updatedAt ? t.hilang : REC[lang].loading}
                            />
                        )
                    ) : bagian === "berkas" ? (
                        <LaciBerkas
                            lang={lang}
                            d={d}
                            rules={rules}
                            vonis={vonis}
                            tandai={boleh ? tandai : undefined}
                            unggah={unggah}
                            canAdd={canAdd}
                            skor={skor}
                        />
                    ) : bagian === "rincian" ? (
                        <LaciRincian
                            lang={lang}
                            d={d}
                            rights={rights}
                            canAdd={canAdd}
                            ipk={ipk}
                            catatan={catatan}
                            onUbah={segar}
                            onHilang={() => (onUbah(), onTutup())}
                        />
                    ) : (
                        <LaciRiwayat lang={lang} d={d} />
                    )}
                </div>
            </Drawer>
            {unggah.alat}
            {minta && c && (
                <MintaPerbaikan
                    lang={lang}
                    nama={c.nama}
                    berkas={ditandai.map((f) => unggah.nama(f.kind))}
                    teks={pesan}
                    onTeks={setPesan}
                    sibuk={sibuk}
                    onClose={() => setMinta(false)}
                    onKirim={async (note) => {
                        if (!(await putus("revision", note))) return;
                        setMinta(false);
                        setPesan("");
                        lanjut(t.minta.terkirim);
                    }}
                />
            )}
            {tanya && (
                <BelumDisimpan
                    lang={lang}
                    body={t.belumTersimpan(
                        [
                            ipk.kotor && t.rincian.ipk,
                            catatan.kotor && t.rincian.catatan,
                            skor.kotor && t.berkas.nilai,
                            usulan.kotor && CS[lang].noteName,
                        ]
                            .filter(Boolean)
                            .join(", "),
                    )}
                    busy={tanya.sibuk}
                    onStay={() => {
                        setTanya(null);
                        setBagian(usulan.kotor ? "cutting" : ipk.kotor || catatan.kotor ? "rincian" : "berkas");
                    }}
                    onDiscard={() => {
                        for (const x of [ipk, catatan, skor, usulan]) x.buang();
                        setTanya(null);
                        tanya.ke();
                    }}
                    onSave={() => {
                        setTanya({ ...tanya, sibuk: true });
                        void pergi(tanya.ke);
                    }}
                />
            )}
        </>
    );
}
