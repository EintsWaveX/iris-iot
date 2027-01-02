/** One group in the slot editor: who holds it, and (this semester) what is different on the slot's next date. */
import { CaretRightIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { Lang } from "../../lib/language";
import { klpLabel } from "../../lib/labels";
import type { JenisKursi } from "../../lib/schedule/slot-draft";
import { J } from "./strings";
import { JS } from "./jadwalStrings";
import { namaGrup, warna } from "./Kode";

const JENIS: JenisKursi[] = ["tetap", "pengganti", "sukarela", "izin"];

/** The button that shows a chosen person and opens the picker. */
export function TombolOrang({
    kode,
    nama,
    kosong,
    label,
    mati,
    onClick,
}: {
    kode: string;
    nama: string;
    kosong: string;
    label: string;
    mati?: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            className="pickbtn"
            aria-label={`${label}: ${kode ? `${nama} (${kode})` : kosong}`}
            disabled={mati}
            onClick={onClick}
        >
            {kode && <b className="chip-a">{kode}</b>}
            <span>{kode ? nama : kosong}</span>
            {!mati && <CaretRightIcon weight="bold" aria-hidden="true" />}
        </button>
    );
}

export default function PasanganBaris(props: {
    lang: Lang;
    g: number;
    klp?: string;
    /** Who holds the group, and how many groups they hold in all. */
    kode: string;
    pegang: number;
    /** Who should have held it but left the slot. */
    keluar?: string;
    nama: (kode: string) => string;
    matiOrang: boolean;
    onOrang: () => void;
    /** Absent for another semester: it has no date. */
    hari?: {
        tanggal: string;
        jenis: JenisKursi;
        ganti: string;
        mati: boolean;
        cari: "ya" | "simpan" | "tidak";
        onJenis: (k: JenisKursi) => void;
        onGanti: () => void;
        onCari: () => void;
    };
}) {
    const { lang, g, kode, nama, hari } = props;
    const t = J[lang];
    const label = namaGrup(g, lang);
    const klp = klpLabel(props.klp);
    const tanya = hari && (hari.jenis === "izin" ? t.whoCovers : t.whoTeaches(hari.tanggal));
    return (
        <li className="pair" style={warna(g)}>
            <span className="grp">
                <i />
                <b>{label}</b>
                {klp && <span className="tag">{klp}</span>}
                {props.pegang > 1 && <span className="tag tag--warn">{t.holds(props.pegang)}</span>}
            </span>
            <TombolOrang
                kode={kode}
                nama={nama(kode)}
                kosong={t.pick}
                label={label}
                mati={props.matiOrang}
                onClick={props.onOrang}
            />
            {props.keluar && <p className="small">{t.pm.seatLost(props.keluar)}</p>}
            {hari && (
                <div className="seg" role="group" aria-label={`${t.kind} ${label}`}>
                    {JENIS.map((k) => (
                        <button
                            key={k}
                            type="button"
                            aria-pressed={hari.jenis === k}
                            disabled={hari.mati}
                            onClick={() => hari.onJenis(k)}
                        >
                            {t.kinds[k]}
                        </button>
                    ))}
                </div>
            )}
            {hari && hari.jenis !== "tetap" && (
                <div className="pair__cover">
                    <span className="lbl">{tanya}</span>
                    <TombolOrang
                        kode={hari.ganti}
                        nama={nama(hari.ganti)}
                        kosong={t.pickCover}
                        label={tanya!}
                        mati={hari.mati}
                        onClick={hari.onGanti}
                    />
                    {!hari.ganti && (
                        <p className="small pair__warn">{hari.jenis === "izin" ? t.noCover : JS[lang].slot.needOne}</p>
                    )}
                    {!hari.ganti && hari.cari !== "tidak" && (
                        <span className="acts">
                            <button
                                type="button"
                                className="btn btn--small"
                                disabled={hari.cari === "simpan"}
                                onClick={hari.onCari}
                            >
                                <MagnifyingGlassIcon aria-hidden="true" />
                                {t.findCover}
                            </button>
                            {hari.cari === "simpan" && <span className="small">{t.saveFirst}</span>}
                        </span>
                    )}
                    <p className="small">{t.kindHint[hari.jenis]}</p>
                </div>
            )}
        </li>
    );
}
