/** The host's lobby: who is in, which questions, and how the game runs. */
import { useMemo } from "react";
import { XIcon } from "@phosphor-icons/react";
import type { IsiBank } from "../../lib/quiz/question-bank";
import { TIPE_SOAL, type PengaturanKuis } from "../../lib/quiz/types";
import { qrSvg } from "../../lib/qr";
import type { Lang } from "../../lib/language";
import Dialog from "../ui/Dialog";
import type { KuisTeks } from "./kuisStrings";
import { Avatar } from "./parts";
import Switch from "../ui/Switch";
import { type Props, type Kirim } from "./Host";

export function Lobi({
    v,
    t,
    kodeSesi,
    bisa,
    kirim,
}: Pick<Props, "v" | "t" | "kodeSesi"> & { bisa: boolean; kirim: Kirim }) {
    const qr = useMemo(() => qrSvg(`${location.origin}/`), []);
    const grup = [...new Set(v.pemain.map((p) => p.kelompok))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
    const keluarkan = (nim: string, nama: string) => {
        kirim("tendang", { nim });
        window.Toast?.show(t.sudahKeluar(nama), "info", { undo: () => kirim("kembalikan", { nim }) });
    };
    return (
        <section className="flex-1 grid gap-5 py-6 content-start">
            <div className="kz-join">
                <div className="kz-qr" role="img" aria-label={location.host} dangerouslySetInnerHTML={{ __html: qr }} />
                <div className="kz-join__t">
                    <h1>{t.gabung}</h1>
                    <p>
                        {t.buka} <b className="mono">{location.host}</b> {t.diHp}
                    </p>
                </div>
                {kodeSesi && (
                    <p className="kz-join__kode mono">
                        <span className="sr">{t.kodeSesi} </span>
                        {kodeSesi}
                    </p>
                )}
            </div>
            <div className="p-6 rounded-card border border-hairline bg-surface-1">
                <div className="kz-pls">
                    <h2>{t.pemainN(v.jumlahPemain)}</h2>
                    <span className="small">{t.ruangIsi(grup.filter((g) => g !== null).length, v.maksPemain)}</span>
                </div>
                {v.pemain.length === 0 && <p className="py-8 text-center text-muted text-[1.15rem]">{t.belumAda}</p>}
                <ul className="kz-kgs">
                    {grup.map((g) => (
                        <li key={g ?? "tanpa"} className="kz-kg">
                            <h3>{g === null ? t.tanpaKelompok : t.kelompokN(g)}</h3>
                            <ul>
                                {v.pemain
                                    .filter((p) => p.kelompok === g)
                                    .map((p) => (
                                        <li key={p.nim} data-off={!p.online || undefined}>
                                            <Avatar nim={p.nim} nama={p.nama} />
                                            <span title={p.nama}>
                                                {p.nama}
                                                {!p.online && <span className="small"> {t.putusKecil}</span>}
                                            </span>
                                            {bisa && (
                                                <button
                                                    type="button"
                                                    className="icon-btn icon-btn--sm"
                                                    aria-label={t.keluarkan(p.nama)}
                                                    onClick={() => keluarkan(p.nim, p.nama)}
                                                >
                                                    <XIcon aria-hidden="true" />
                                                </button>
                                            )}
                                        </li>
                                    ))}
                            </ul>
                        </li>
                    ))}
                </ul>
                {bisa && v.dikeluarkan.length > 0 && (
                    <div className="kz-luar">
                        <h3>{t.daftarKeluar}</h3>
                        <ul>
                            {v.dikeluarkan.map((p) => (
                                <li key={p.nim}>
                                    {p.nama}
                                    <button
                                        type="button"
                                        className="linkbtn"
                                        onClick={() => kirim("kembalikan", { nim: p.nim })}
                                    >
                                        {t.masukkanLagi}
                                        <span className="sr"> {p.nama}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </section>
    );
}

/** One choice of the quiz: the usual ones, and the one in force when it is another. */
function Pilih<T extends string | number>({
    label,
    nilai,
    opsi,
    onPilih,
}: {
    label: string;
    nilai: T;
    opsi: [T, string][];
    onPilih(v: T): void;
}) {
    return (
        <div className="kz-fld">
            <span className="lbl">{label}</span>
            <div className="seg seg--wrap" role="group" aria-label={label}>
                {opsi.map(([x, l]) => (
                    <button key={x} type="button" aria-pressed={x === nilai} onClick={() => onPilih(x)}>
                        {l}
                    </button>
                ))}
            </div>
        </div>
    );
}

export function Atur({
    p,
    isi,
    t,
    lang,
    kirim,
    onClose,
}: {
    p: PengaturanKuis;
    isi: IsiBank;
    t: KuisTeks;
    lang: Lang;
    kirim: Kirim;
    onClose(): void;
}) {
    const maks = isi[p.sumber];
    const angka = (biasa: number[], kini: number): [number, string][] =>
        [...new Set([...biasa, kini])].sort((a, b) => a - b).map((n) => [n, String(n)]);
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.aturKuis}
            sub={t.aturSub}
            lang={lang}
            actions={
                <button type="button" className="btn btn--primary" onClick={onClose}>
                    {t.selesai}
                </button>
            }
        >
            <div className="kz-atur">
                <Pilih
                    label={t.soalDari}
                    nilai={p.sumber}
                    opsi={[
                        ["semua", t.semuaTipe],
                        ...TIPE_SOAL.filter((x) => isi[x]).map((x): [PengaturanKuis["sumber"], string] => [x, x]),
                    ]}
                    onPilih={(sumber) => kirim("atur", { sumber })}
                />
                <Pilih
                    label={t.jumlahSoal}
                    nilai={p.jumlah}
                    opsi={angka(
                        [5, 10, 15, maks].filter((n) => n <= maks),
                        p.jumlah,
                    )}
                    onPilih={(jumlah) => kirim("atur", { jumlah })}
                />
                <div>
                    <Pilih
                        label={t.waktuSoal}
                        nilai={p.detik}
                        opsi={angka([10, 15, 20, 30, 45, 60], p.detik)}
                        onPilih={(detik) => kirim("atur", { detik })}
                    />
                    <p className="small">{t.detikPerSoal}</p>
                </div>
                <Switch checked={p.acak} onChange={(on) => kirim("atur", { acak: on })}>
                    <span>{t.acak}</span>
                </Switch>
            </div>
        </Dialog>
    );
}

// ---------- question and reveal
