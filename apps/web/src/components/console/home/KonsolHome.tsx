/** The Konsol without a running session: my day, what waits for me, and my month. */
import { useState } from "react";
import { CalendarPlusIcon, ClipboardTextIcon, KeyIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { getJson, href, tanggalPanjang, type Me } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import { SESI_CAP_MENIT, SLOT_MULAI } from "../../../lib/schedule/timetable";
import { useMenitWib } from "../../../lib/clock";
import type { Lang } from "../../../lib/language";
import { hariKonsol, slotAwal, slotBerikut, type Beranda } from "../../../lib/console/home";
import { hariLabel } from "../../../lib/labels";
import { useDirektori } from "../../../lib/team/people";
import { menitDariJam } from "../../../lib/session/start-rules";
import PageHeader from "../../ui/PageHeader";
import type { SesiBerjalan } from "../PilihSesi";
import type { PrepTab } from "../../../lib/session/preparation";
import type { Strings } from "../strings";
import Bulanku from "./Bulanku";
import Hari from "./Hari";
import { TombolAbaikan, useAbaikan } from "../../ui/Abaikan";
import { HV } from "./homeV2Strings";
import Luncur from "./Luncur";
import Menunggu from "./Menunggu";
import SusulanDialog from "./SusulanDialog";

interface HomeProps {
    t: Strings;
    lang: Lang;
    me: Me;
    /** Sessions running now; a start that cannot share the lab with them asks first. */
    berjalan: SesiBerjalan[];
    /** `id`: the session just started, when the answer names it. */
    onStarted: (id?: number) => void;
    /** Opens Persiapan on a slot ("2-1": Selasa, slot 1), a makeup draft ("d12") or its own pick. */
    onPrep: (pilih: string | null, tab?: PrepTab) => void;
    onTable: (sesiId: number) => void;
    onSeelabsSesi: (sesiId: number) => void;
    onRekap: (sesiId: number) => void;
}

/** The password notice, put aside (src/lib/ignored.ts). */
const KUNCI_SANDI = "sandi:saya";
const HARI_SELESAI = menitDariJam(SLOT_MULAI[4]!) + SESI_CAP_MENIT;

export default function KonsolHome(p: HomeProps) {
    const { t, lang, me } = p;
    const v = HV[lang];
    const dir = useDirektori();
    const menit = useMenitWib();
    const [pilih, setPilih] = useState<number | null>(null);
    const [susulan, setSusulan] = useState(false);
    const beranda = usePoll(
        () =>
            getJson<{ ok: boolean } & Beranda>("/api/session/beranda").then((x) =>
                x.ok ? x : Promise.reject(new Error("beranda")),
            ),
        120_000,
        true,
        ["sesi", "jadwal", "tim", "akses", "server", "roster", "presentasi", "nilai", "hadir", "tot"],
    );
    const abai = useAbaikan(lang);
    const b = beranda.data;
    const aku = (me.kode ?? "").toUpperCase();
    const penuh = me.hak?.pair === true;
    const nama = (k: string) => {
        const a = [...dir.byNim.values()].find((x) => x.kode?.toUpperCase() === k);
        return a ? `${a.nama} (${k})` : k;
    };

    const hari = b ? hariKonsol(b, menit, aku) : [];
    const sel = pilih ?? (b ? slotAwal(hari) : 1);
    const s = hari.find((x) => x.slot === sel);
    const lanjut = b ? slotBerikut(b) : null;
    const usai =
        b && menit >= HARI_SELESAI
            ? lanjut
                ? v.dayOver(`${tanggalPanjang(lanjut.tanggal, lang)}, ${SLOT_MULAI[lanjut.slot]}`)
                : v.dayOverNone
            : undefined;

    return (
        <div className="v2">
            <div className="wrap khome">
                <PageHeader
                    title={v.greet(me.nama.split(" ")[0]!)}
                    eyebrow={b ? v.eyebrow(tanggalPanjang(b.tanggal, lang)) : undefined}
                    context={usai}
                    action={
                        <div className="acts">
                            {penuh && b && (
                                <button type="button" className="btn" onClick={() => setSusulan(true)}>
                                    <CalendarPlusIcon aria-hidden="true" />
                                    {v.makeup}
                                </button>
                            )}
                            <button
                                type="button"
                                className="btn"
                                onClick={() => p.onPrep(s && !s.kosong && b ? `${b.hari}-${s.slot}` : null)}
                            >
                                <ClipboardTextIcon aria-hidden="true" />
                                {v.prep}
                            </button>
                        </div>
                    }
                />
                {me.perluAturSandi && abai.siap && !abai.punya(KUNCI_SANDI) && (
                    <div className="gbanner gbanner--warn">
                        <KeyIcon aria-hidden="true" />
                        <p>
                            <b>{v.pw}</b> <span>{v.pwBody}</span>
                        </p>
                        <a className="btn btn--small" href={`${href(lang, "/account")}#sandi`}>
                            {v.pwGo}
                        </a>
                        <TombolAbaikan abai={abai} kunci={KUNCI_SANDI} />
                    </div>
                )}
                {!b || !s ? (
                    beranda.errors > 0 ? (
                        <div className="sv sv--error khome__fail">
                            <div>
                                <WarningCircleIcon aria-hidden="true" />
                                <h2>{v.failTitle}</h2>
                                <p>{v.failBody}</p>
                                <button type="button" className="btn btn--primary" onClick={beranda.refresh}>
                                    {v.retry}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="khome__skel" aria-busy="true">
                            <span />
                            <span />
                        </div>
                    )
                ) : (
                    <>
                        <Hari
                            hari={hari}
                            sel={sel}
                            onPick={setPilih}
                            aku={aku}
                            nama={nama}
                            lang={lang}
                            label={v.today(hariLabel(b.hari, lang))}
                        />
                        <div className="khome__grid">
                            <Luncur
                                key={sel}
                                t={t}
                                lang={lang}
                                b={b}
                                s={s}
                                menit={menit}
                                aku={aku}
                                penuh={penuh}
                                jadwal={me.hak?.jadwal !== undefined && me.hak.jadwal !== false}
                                berjalan={p.berjalan}
                                nama={nama}
                                onTouch={() => setPilih(sel)}
                                onChanged={beranda.refresh}
                                onStarted={p.onStarted}
                                onPrep={p.onPrep}
                                onTable={p.onTable}
                                onSeelabsSesi={p.onSeelabsSesi}
                                onRekap={p.onRekap}
                                onSusulan={() => setSusulan(true)}
                            />
                            <Menunggu
                                b={b}
                                lang={lang}
                                nama={dir.nama}
                                onChanged={beranda.refresh}
                                onTable={p.onTable}
                                onSeelabsSesi={p.onSeelabsSesi}
                            />
                        </div>
                        <Bulanku b={b} nim={me.nim} lang={lang} />
                    </>
                )}
                {susulan && b && (
                    <SusulanDialog
                        t={t}
                        lang={lang}
                        b={b}
                        berjalan={p.berjalan}
                        onStarted={p.onStarted}
                        onPrep={p.onPrep}
                        onClose={() => setSusulan(false)}
                    />
                )}
            </div>
        </div>
    );
}
