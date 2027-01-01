import { Fragment, useEffect, useReducer, useRef, useState } from "react";
import { CrosshairIcon } from "@phosphor-icons/react";
import { jamDetik } from "../../lib/app";
import Badge from "../ui/Badge";
import Tabs from "../ui/Tabs";
import { bacaJalur, catatPesan, dengarRekam, panggilan, pesan, samarkan, type Pesan } from "./rekam";
import { bilangan, ukuran, usePanel } from "./zsh";
import { Paged } from "../ui/Pager";

const BAGIAN = [
    ["elemen", "Elemen"],
    ["konsol", "Konsol"],
    ["jaringan", "Jaringan"],
    ["simpan", "Penyimpanan"],
] as const;

/** A look at the page underneath, in this browser only: nothing here is sent anywhere. */
export default function Inspeksi({
    onPilih,
    onDapat,
}: {
    /** The panel goes to the bottom while an element is picked. */ onPilih(memilih: boolean): void;
    /** One was picked: the panel stays there, or it would cover it. */ onDapat(): void;
}) {
    const [bagian, setBagian] = useState<string>("elemen");
    const [, ulang] = useReducer((n: number) => n + 1, 0);
    useEffect(() => dengarRekam(ulang), []);
    return (
        <>
            <Tabs
                label="Inspeksi"
                panels
                tabs={BAGIAN.map(([id, label]) => ({ id: `z-${id}`, label }))}
                value={`z-${bagian}`}
                onChange={(id) => setBagian(id.slice(2))}
            />
            <div role="tabpanel" id={`p-z-${bagian}`} aria-labelledby={`t-z-${bagian}`} className="zsh__pane">
                {bagian === "elemen" && <Elemen onPilih={onPilih} onDapat={onDapat} />}
                {bagian === "konsol" && <Konsol />}
                {bagian === "jaringan" && <Jaringan />}
                {bagian === "simpan" && <Simpanan />}
            </div>
        </>
    );
}

const namaPulau = (el: Element): string => {
    try {
        return (JSON.parse(el.closest("astro-island")?.getAttribute("opts") ?? "") as { name: string }).name;
    } catch {
        return "– (HTML statis)";
    }
};
const jalurKe = (el: Element): string => {
    const p: string[] = [];
    for (let x: Element | null = el; x && x !== document.body; x = x.parentElement)
        p.unshift([x.tagName.toLowerCase(), ...[...x.classList].filter((c) => !c.startsWith("zsh-"))].join("."));
    return p.join(" › ");
};

function Elemen({ onPilih, onDapat }: { onPilih(m: boolean): void; onDapat(): void }) {
    const { kabar } = usePanel();
    const [memilih, setMemilih] = useState(false);
    const [el, setEl] = useState<Element | null>(null);
    const teks = useRef<HTMLInputElement>(null);

    useEffect(() => {
        onPilih(memilih);
        if (!memilih) return;
        let hover: Element | null = null;
        const bawah = (e: Event) => {
            const t = e.target as Element;
            return t.closest(".zsh, .zsh-fab, dialog") ? null : t;
        };
        const lewat = (e: Event) => {
            hover?.classList.remove("zsh-hover");
            hover = bawah(e);
            hover?.classList.add("zsh-hover");
        };
        // A picked link or button must not also act.
        const tahan = (e: Event) => {
            if (!bawah(e)) return;
            e.preventDefault();
            e.stopPropagation();
        };
        const klik = (e: Event) => {
            const t = bawah(e);
            if (!t) return;
            tahan(e);
            setEl(t);
            onDapat();
            setMemilih(false);
        };
        const batal = (e: KeyboardEvent) => {
            if (e.key !== "Escape") return;
            tahan(e);
            e.stopPropagation();
            setMemilih(false);
        };
        document.body.classList.add("zsh-picking");
        document.addEventListener("pointerover", lewat);
        document.addEventListener("pointerdown", tahan, true);
        document.addEventListener("click", klik, true);
        document.addEventListener("keydown", batal, true);
        return () => {
            hover?.classList.remove("zsh-hover");
            document.body.classList.remove("zsh-picking");
            document.removeEventListener("pointerover", lewat);
            document.removeEventListener("pointerdown", tahan, true);
            document.removeEventListener("click", klik, true);
            document.removeEventListener("keydown", batal, true);
        };
    }, [memilih, onPilih]);
    useEffect(() => {
        el?.classList.add("zsh-picked");
        return () => el?.classList.remove("zsh-picked");
    }, [el]);

    const cs = el?.isConnected ? getComputedStyle(el) : null;
    const kotak = el?.getBoundingClientRect();
    const sisi = (p: string) =>
        ["top", "right", "bottom", "left"].map((s) => cs!.getPropertyValue(`${p}-${s}`)).join(" ");
    const isi = el && [...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
    return (
        <>
            <div className="acts">
                <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => {
                        setMemilih(true);
                        kabar("Arahkan ke elemen di halaman, lalu klik. Esc membatalkan.");
                    }}
                >
                    <CrosshairIcon aria-hidden="true" />
                    Pilih Elemen di Halaman
                </button>
                <span className="small">Panel turun ke bawah; arahkan lalu klik elemen. Esc membatalkan.</span>
            </div>
            {el && cs && kotak ? (
                <div className="zsh__ins">
                    <p className="mono small m-0 p-2 rounded-ctl bg-surface-2 break-all">{jalurKe(el)}</p>
                    <dl className="zsh__kv mono">
                        {[
                            ["Komponen", namaPulau(el)],
                            ["Ukuran", `${bilangan(kotak.width)} × ${bilangan(kotak.height)} px`],
                            ["Margin", sisi("margin")],
                            ["Padding", sisi("padding")],
                            ["Warna", cs.color],
                            ["Latar", cs.backgroundColor],
                            ["Huruf", `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily.split(",")[0]}`],
                            ["Tampilan", cs.display],
                        ].map(([k, v]) => (
                            <Fragment key={k}>
                                <dt>{k}</dt>
                                <dd>{v}</dd>
                            </Fragment>
                        ))}
                    </dl>
                    {isi && (
                        <label className="fld">
                            <span>Teks (sementara, hilang saat halaman dimuat ulang)</span>
                            <input
                                key={jalurKe(el)}
                                ref={teks}
                                defaultValue={isi.textContent!.trim()}
                                onChange={(e) => (isi.textContent = e.target.value)}
                            />
                        </label>
                    )}
                </div>
            ) : (
                <p className="small">Belum ada elemen yang dipilih.</p>
            )}
        </>
    );
}

export function Tingkat({ nilai, onUbah, info }: { nilai: string; onUbah(v: string): void; info?: boolean }) {
    return (
        <div className="seg" role="group" aria-label="Tingkat">
            {[["semua", "Semua"], ...(info ? [["info", "Info"]] : []), ["warn", "Peringatan"], ["error", "Galat"]].map(
                ([id, nama]) => (
                    <button key={id} type="button" aria-pressed={nilai === id} onClick={() => onUbah(id!)}>
                        {nama}
                    </button>
                ),
            )}
        </div>
    );
}

function Konsol() {
    const [tingkat, setTingkat] = useState("semua");
    const tampil = pesan.filter((p) => tingkat === "semua" || p.tingkat === tingkat);
    const baca = (jalur: string) => {
        let t: Pesan["tingkat"] = "info";
        let isi: string;
        try {
            isi = bacaJalur(jalur);
        } catch (e) {
            t = "error";
            isi = (e as Error).message;
        }
        catatPesan(t, `> ${jalur}  ${isi}`);
    };
    return (
        <>
            <Tingkat nilai={tingkat} onUbah={setTingkat} info />
            {tampil.length ? (
                <ol className="zsh__log mono small">
                    {tampil.map((p) => (
                        <li key={p.id} data-tingkat={p.tingkat}>
                            <span>{jamDetik(new Date(p.pada).toISOString())}</span>
                            <span>{p.isi}</span>
                        </li>
                    ))}
                </ol>
            ) : (
                <p className="small">Belum ada pesan sejak panel dimuat.</p>
            )}
            <label className="field mono">
                <span>&gt;</span>
                <input
                    placeholder="document.title"
                    aria-label="Baca nilai di halaman ini"
                    spellCheck={false}
                    onKeyDown={(e) => {
                        if (e.key !== "Enter" || !e.currentTarget.value.trim()) return;
                        baca(e.currentTarget.value);
                        e.currentTarget.value = "";
                    }}
                />
            </label>
            <p className="small">
                Membaca satu nilai, misalnya location.href. Kode tidak dijalankan: aturan keamanan situs menutupnya.
                Untuk itu pakai F12.
            </p>
        </>
    );
}

function Jaringan() {
    const [pilih, setPilih] = useState<number | null>(null);
    const satu = panggilan.find((p) => p.id === pilih);
    if (!panggilan.length) return <p className="small">Belum ada panggilan API sejak halaman dimuat.</p>;
    return (
        <>
            <Paged items={panggilan.toReversed()} id="zsh-panggilan" size={20}>
                {(hal) => (
                    <div className="tw11 zsh__hasil">
                        <table className="zsh__grid">
                            <thead>
                                <tr>
                                    <th>Metode</th>
                                    <th>Alamat</th>
                                    <th>Status</th>
                                    <th>Waktu</th>
                                    <th>Ukuran</th>
                                </tr>
                            </thead>
                            <tbody>
                                {hal.map((p) => (
                                    <tr key={p.id}>
                                        <td className="mono">{p.metode}</td>
                                        <td>
                                            <button
                                                type="button"
                                                className="zsh__link mono small"
                                                aria-pressed={p.id === pilih}
                                                onClick={() => setPilih(p.id === pilih ? null : p.id)}
                                            >
                                                {p.alamat}
                                            </button>
                                        </td>
                                        <td>
                                            <Badge tone={p.status >= 200 && p.status < 400 ? "ok" : "danger"}>
                                                {p.status || "gagal"}
                                            </Badge>
                                        </td>
                                        <td className="mono small">{bilangan(p.ms)} ms</td>
                                        <td className="mono small">{ukuran(p.ukuran)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Paged>
            {satu && (
                <pre className="zsh__pre">
                    {[`${satu.metode} ${satu.alamat}`, satu.kirim && `Dikirim: ${satu.kirim}`, satu.jawab]
                        .filter(Boolean)
                        .join("\n\n")}
                </pre>
            )}
        </>
    );
}

function Simpanan() {
    const { kabar } = usePanel();
    const [, ulang] = useReducer((n: number) => n + 1, 0);
    const isi = [
        ...document.cookie
            .split("; ")
            .filter(Boolean)
            .map((c) => ({
                tempat: "Cookie",
                nama: c.split("=")[0]!,
                nilai: "••••••••",
                hapus: () => void (document.cookie = `${c.split("=")[0]}=; Path=/; Max-Age=0`),
            })),
        ...(
            [
                ["localStorage", localStorage],
                ["sessionStorage", sessionStorage],
            ] as const
        ).flatMap(([tempat, s]) =>
            Object.keys(s).map((nama) => ({
                tempat,
                nama,
                nilai: samarkan(JSON.stringify({ [nama]: s.getItem(nama) }))
                    .replace(/^\{"(?:[^"\\]|\\.)*":/, "")
                    .replace(/\}$/, ""),
                hapus: () => s.removeItem(nama),
            })),
        ),
    ];
    return (
        <>
            <ul className="zsh__list">
                {isi.map((x) => (
                    <li key={`${x.tempat}-${x.nama}`}>
                        <span className="mono">{x.nama}</span>
                        <span className="mono small flex-1 min-w-0 truncate">{x.nilai}</span>
                        <Badge tone="muted">{x.tempat}</Badge>
                        <button
                            type="button"
                            className="btn btn--small btn--danger"
                            onClick={() => {
                                x.hapus();
                                ulang();
                                kabar(`${x.nama} dihapus dari browser ini.`);
                            }}
                        >
                            Hapus
                        </button>
                    </li>
                ))}
            </ul>
            <p className="small">
                Cookie masuk IRIS dan ZSH bertanda HttpOnly, jadi tidak terbaca dari halaman mana pun, termasuk dari
                sini.
            </p>
        </>
    );
}
