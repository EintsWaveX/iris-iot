/** Cocokkan KLP: gives each group its SeeLabs KLP number from the robot's last pull. Nothing is saved here; the roster's own save keeps it. */
import { useMemo, useState } from "react";
import { getJson } from "../../../lib/app";
import type { Lang } from "../../../lib/language";
import { kelompokLabel } from "../../../lib/labels";
import type { Grup } from "../../../lib/session/preparation";
import { bedaKlp, cocokkanKlp, type KlpSeelabs } from "../../../lib/seelabs/seelabs";
import Badge from "../../ui/Badge";
import Dialog from "../../ui/Dialog";
import { RB } from "../seelabs/robotStrings";
import { kapanRobot } from "../seelabs/SeelabsRobotCard";
import { SL } from "../seelabs/strings";
import type { Praktikan } from "./useRoster";

interface Tarikan {
    ok: boolean;
    pada: string | null;
    kelompok: Record<string, { klp: number; anggota: { nim: string }[] }[]> | null;
}

export default function KlpDialog({
    lang,
    grup,
    daftar,
    onTutup,
    onPakai,
}: {
    lang: Lang;
    grup: Grup[];
    daftar: Praktikan[];
    onTutup: () => void;
    onPakai: (klp: Map<number, string>) => void;
}) {
    const t = SL[lang];
    const rb = RB[lang];
    const [klp, setKlp] = useState<KlpSeelabs[]>([]);
    const [pada, setPada] = useState("");
    const [cek, setCek] = useState<number | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const isi = useMemo(
        () => grup.filter((g) => g.members.length).map((g) => ({ nomor: g.nomor, nim: g.members.map((m) => m.nim) })),
        [grup],
    );
    const hasil = useMemo(() => cocokkanKlp(isi, klp), [isi, klp]);
    const cocok = hasil.filter((h) => h.klp);
    const orang = (nim: string) => (
        <>
            <span className="mono">{nim}</span> {daftar.find((x) => x.nim === nim)?.nama}
        </>
    );

    async function ambil() {
        setSibuk(true);
        const d = await getJson<Tarikan>("/api/session/robot?kelompok=1").catch(() => null);
        setSibuk(false);
        if (!d?.ok || !d.kelompok || !d.pada) return window.Toast?.show(rb.klpRobotNone, "warn");
        setKlp(
            Object.values(d.kelompok)
                .flat()
                .map((g) => ({ klp: String(g.klp), nim: g.anggota.map((a) => a.nim) })),
        );
        setPada(rb.klpRobotAt(kapanRobot(d.pada, lang)));
    }

    return (
        <Dialog
            open
            onClose={onTutup}
            title={t.matchTitle}
            sub={t.matchSub}
            size="wide"
            lang={lang}
            actions={
                <>
                    <button
                        type="button"
                        className="btn"
                        disabled={sibuk}
                        aria-busy={sibuk || undefined}
                        onClick={() => void ambil()}
                    >
                        {rb.klpFromRobot}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!cocok.length}
                        onClick={() => {
                            onPakai(new Map(cocok.map((h) => [h.nomor, h.klp!])));
                            window.Toast?.show(t.matchApplied, "ok");
                            onTutup();
                        }}
                    >
                        {t.matchApply}
                    </button>
                </>
            }
        >
            <p className="small" role="status">
                {klp.length ? `${t.matchRead(klp.length)} ${pada}` : t.matchNone}
            </p>
            {klp.length > 0 && (
                <ul className="klpm">
                    {hasil.map((h) => {
                        const lama = grup.find((g) => g.nomor === h.nomor)?.klp;
                        const kurang = !!h.klp && h.cocok < h.total;
                        const beda =
                            kurang && cek === h.nomor
                                ? bedaKlp(isi.find((g) => g.nomor === h.nomor)!.nim, h.klp!, klp)
                                : null;
                        return (
                            <li key={h.nomor}>
                                <b>{kelompokLabel(h.nomor, lang)}</b>
                                <span>
                                    {h.klp ? (
                                        <b className="mono">{t.klpChip(h.klp)}</b>
                                    ) : (
                                        <span className="small">{t.matchNoKlp}</span>
                                    )}{" "}
                                    {h.klp && lama && lama !== h.klp && <s className="small mono">{t.klpChip(lama)}</s>}
                                </span>
                                {h.klp && <Badge tone={kurang ? "warn" : "ok"}>{t.matchRow(h.cocok, h.total)}</Badge>}
                                {kurang && (
                                    <button
                                        type="button"
                                        className="linkbtn"
                                        aria-expanded={cek === h.nomor}
                                        onClick={() => setCek(cek === h.nomor ? null : h.nomor)}
                                    >
                                        {t.matchCek}
                                    </button>
                                )}
                                {beda && (
                                    <div className="klpm__beda">
                                        {beda.hanyaIris.length > 0 && <b>{t.matchHanyaIris(h.klp!)}</b>}
                                        {beda.hanyaIris.map((x) => (
                                            <p key={x.nim}>
                                                {orang(x.nim)}{" "}
                                                <span className="small">
                                                    {x.diKlp ? t.matchDiKlp(x.diKlp) : t.matchTanpaKlp}
                                                </span>
                                            </p>
                                        ))}
                                        {beda.hanyaSeelabs.length > 0 && <b>{t.matchHanyaSeelabs(h.klp!)}</b>}
                                        {beda.hanyaSeelabs.map((nim) => {
                                            const di = isi.find((g) => g.nim.includes(nim));
                                            return (
                                                <p key={nim}>
                                                    {orang(nim)}{" "}
                                                    <span className="small">
                                                        {di
                                                            ? t.matchDiKelompok(kelompokLabel(di.nomor, lang))
                                                            : t.matchTanpaKelompok}
                                                    </span>
                                                </p>
                                            );
                                        })}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </Dialog>
    );
}
