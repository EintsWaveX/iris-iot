import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
    CheckCircleIcon,
    CrosshairIcon,
    DatabaseIcon,
    EyeIcon,
    GearSixIcon,
    GlobeIcon,
    HeartbeatIcon,
    LockSimpleIcon,
    ScrollIcon,
    ShieldStarIcon,
    SquaresFourIcon,
    TerminalWindowIcon,
    UsersIcon,
    WarningCircleIcon,
    WrenchIcon,
    XIcon,
} from "@phosphor-icons/react";
import { SITE_HOSTS } from "../../lib/hosts";
import Badge from "../ui/Badge";
import Dialog from "../ui/Dialog";
import HoldButton from "../ui/HoldButton";
import Tabs from "../ui/Tabs";
import AkunZsh from "./AkunZsh";
import BasisData from "./BasisData";
import Inspeksi from "./Inspeksi";
import Kesehatan from "./Kesehatan";
import { hapusLihat, sedangLihat } from "./lihat";
import LogZsh from "./LogZsh";
import Memuat from "./Memuat";
import Ringkas from "./Ringkas";
import Sistem from "./Sistem";
import Situs from "./Situs";
import Terminal from "./Terminal";
import TampilanSitus from "./TampilanSitus";
import { useLetak } from "./useLetak";
import { kirim, PanelZsh as Konteks, pesanZsh, type Isi, type Jawaban, type Panel, type Tanya } from "./zsh";

const TAB = [
    { id: "z-ringkas", label: "Ringkas", icon: <SquaresFourIcon aria-hidden="true" /> },
    { id: "z-situs", label: "Situs", icon: <GlobeIcon aria-hidden="true" /> },
    { id: "z-db", label: "Basis Data", icon: <DatabaseIcon aria-hidden="true" /> },
    { id: "z-inspeksi", label: "Inspeksi", icon: <CrosshairIcon aria-hidden="true" /> },
    { id: "z-akun", label: "Akun", icon: <UsersIcon aria-hidden="true" /> },
    { id: "z-log", label: "Log", icon: <ScrollIcon aria-hidden="true" /> },
    { id: "z-kesehatan", label: "Kesehatan", icon: <HeartbeatIcon aria-hidden="true" /> },
    { id: "z-sistem", label: "Sistem", icon: <GearSixIcon aria-hidden="true" /> },
    { id: "z-terminal", label: "Terminal", icon: <TerminalWindowIcon aria-hidden="true" /> },
];
const PRODUKSI = SITE_HOSTS.some((h) => h === location.host);
const DIAM_MS = 15 * 60_000;
const TULIS_MS = 10 * 60_000;
/** "akses": Cloudflare Access let nobody through; "masuk": it did, ZSH does not know them yet. */
type Keadaan = "tanya" | "akses" | "masuk" | "terkunci" | "terbuka";
const kabar: Panel["kabar"] = (pesan, nada = "ok") => window.Toast?.show(pesan, nada);

const adaKetikan = (t: EventTarget | null) =>
    t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export default function PanelZsh({
    awal,
    onMati,
}: {
    /** Opens by itself (the /zsh page). */ awal: boolean;
    /** This server has no ZSH. */ onMati(): void;
}) {
    const [buka, setBuka] = useState(awal);
    const [keadaan, setKeadaan] = useState<Keadaan>("tanya");
    const [tab, setTab] = useState("z-ringkas");
    const [memilih, setMemilih] = useState(false);
    const [rawat, setRawat] = useState(false);
    const [lihat, setLihat] = useState(sedangLihat);
    const [habis, setHabis] = useState(0);
    const [tulisSampai, setTulisSampai] = useState(0);
    const [tanya, setTanya] = useState<(Tanya & { jawab(ya: boolean): void }) | null>(null);
    const [tanyaKode, setTanyaKode] = useState<{
        judul: string;
        isi: string;
        jawab(ya: boolean): void;
    } | null>(null);
    const panel = useRef<HTMLElement>(null);
    const tombol = useRef<HTMLButtonElement>(null);
    const letak = useLetak(panel, buka, memilih);
    const kontak = useRef(0);
    const pernah = useRef(false);

    /** The server counted activity: a press in the panel, or a code. */
    const hidup = useCallback(() => {
        kontak.current = Date.now();
        setHabis(Date.now() + DIAM_MS);
    }, []);
    const terbuka = useCallback(() => {
        hidup();
        setTulisSampai(Date.now() + TULIS_MS);
        setKeadaan("terbuka");
    }, [hidup]);
    const tolak = useCallback(
        (kode: string): boolean => {
            if (kode === "tidak_ditemukan") onMati();
            else if (kode === "akses" || kode === "masuk" || kode === "terkunci") setKeadaan(kode);
            else return false;
            return true;
        },
        [onMati],
    );

    const kode = useCallback<Panel["kode"]>(
        (
            judul = "Kode Autentikator",
            isi = "Perubahan meminta kode yang baru. Sesudahnya Anda bisa mengubah selama 10 menit.",
        ) => new Promise<boolean>((jawab) => setTanyaKode({ judul, isi, jawab })),
        [],
    );
    const z = useCallback(
        async <T,>(aksi: string, isi: Isi = {}): Promise<Jawaban<T>> => {
            let r = await kirim<T>(aksi, isi);
            if (!r.ok && r.kode === "perlu_kode") {
                setTulisSampai(0);
                if (!(await kode())) return r;
                r = await kirim<T>(aksi, isi);
            }
            if (!r.ok && !tolak(r.kode) && !isi.diam) kabar(pesanZsh(r), "danger");
            return r;
        },
        [kode, tolak],
    );
    const tahan = useCallback<Panel["tahan"]>((t) => new Promise((jawab) => setTanya({ ...t, jawab })), []);
    const nilai = useMemo<Panel>(
        () => ({ z, tahan, kode, kabar, tulisSampai, buka: (t) => setTab(`z-${t}`), rawat: setRawat }),
        [z, tahan, kode, tulisSampai],
    );

    const periksa = useCallback(
        async (isi: Isi = {}) => {
            const r = await kirim<{ keadaan: "terbuka" | "terkunci"; diamMs: number; tulisMs: number }>("keadaan");
            if (!r.ok) return void (tolak(r.kode) || isi.diam || kabar(pesanZsh(r), "danger"));
            setHabis(Date.now() + r.diamMs);
            setTulisSampai(r.tulisMs ? Date.now() + r.tulisMs : 0);
            setKeadaan(r.keadaan);
        },
        [tolak],
    );
    // Asked only once the panel is opened: a page load alone sends nothing.
    useEffect(() => {
        if (!buka) {
            if (pernah.current) tombol.current?.focus({ preventScroll: true });
            return;
        }
        pernah.current = true;
        panel.current?.focus({ preventScroll: true });
        if (keadaan !== "terbuka") void periksa();
    }, [buka, periksa]);
    useEffect(() => {
        if (buka && keadaan === "terbuka")
            void kirim<{ perawatan: boolean }>("keadaan").then((r) => r.ok && setRawat(r.perawatan));
    }, [buka, keadaan]);
    // The server locks by itself; this takes the data off the screen at the same moment.
    useEffect(() => {
        if (keadaan !== "terbuka") return;
        const t = setInterval(() => {
            if (Date.now() >= habis) setKeadaan("terkunci");
        }, 1000);
        return () => clearInterval(t);
    }, [keadaan, habis]);
    useEffect(() => {
        if (keadaan === "terbuka") return;
        // A question about a change does not outlive the panel's lock.
        setTanya((t) => (t?.jawab(false), null));
        setTanyaKode((t) => (t?.jawab(false), null));
    }, [keadaan]);

    // The server ends a view after half an hour; the page on screen is still that person's.
    useEffect(() => {
        if (!lihat) return;
        const t = setTimeout(() => void selesaiLihat(), Math.max(0, lihat.sampai - Date.now()));
        return () => clearTimeout(t);
    }, [lihat]);

    const tutup = useCallback(() => setBuka(false), []);
    useEffect(() => {
        const tekan = (e: globalThis.KeyboardEvent) => {
            // In a text field the same keys mean "redo".
            if (
                !(e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "z") ||
                (adaKetikan(e.target) && !panel.current?.contains(e.target as Node))
            )
                return;
            e.preventDefault();
            setBuka((b) => !b);
        };
        document.addEventListener("keydown", tekan);
        return () => document.removeEventListener("keydown", tekan);
    }, []);

    /** A key or a press in the panel, and only that, puts off the lock: the server hears of it once a minute at most. */
    function sentuh() {
        if (keadaan !== "terbuka" || Date.now() - kontak.current < 60_000) return;
        kontak.current = Date.now();
        void z("aktif", { diam: true }).then((r) => r.ok && hidup());
    }
    function tombolPanel(e: KeyboardEvent) {
        sentuh();
        // Something open inside (a date's month, a dialog) takes the key for itself.
        if (e.key === "Escape" && !memilih && !e.defaultPrevented && !(e.target as Element).closest("dialog")) tutup();
    }
    async function kunci() {
        setKeadaan("terkunci");
        await kirim("kunci");
    }
    async function selesaiLihat() {
        const r = await kirim("lihat-selesai");
        if (!r.ok) return kabar(pesanZsh(r), "danger");
        hapusLihat();
        setLihat(null);
        location.assign("/");
    }

    const tandaLihat = lihat && (
        <span className="zsh__asview badge badge--warn">
            <EyeIcon aria-hidden="true" />
            <span>Melihat sebagai {lihat.nama} · hanya lihat</span>
            <button type="button" className="btn btn--small btn--ghost" onClick={() => void selesaiLihat()}>
                Selesai
            </button>
        </span>
    );

    return (
        <Konteks.Provider value={nilai}>
            <div className="zsh-kiri" hidden={buka}>
                <button
                    ref={tombol}
                    type="button"
                    className="zsh-fab"
                    aria-label="Buka Panel ZSH (Ctrl+Shift+Z)"
                    onClick={() => setBuka(true)}
                >
                    <ShieldStarIcon aria-hidden="true" />
                    ZSH
                </button>
                {tandaLihat}
            </div>
            {letak.luar}
            <section
                ref={panel}
                className={`zsh zsh--${letak.mode}`}
                style={letak.style}
                aria-label="Panel ZSH"
                tabIndex={-1}
                hidden={!buka}
                onPointerDown={sentuh}
                onKeyDown={tombolPanel}
            >
                <header className="zsh__bar" {...letak.bar}>
                    <b className="zsh__mark">
                        <ShieldStarIcon aria-hidden="true" />
                        ZSH
                    </b>
                    <Badge tone={PRODUKSI ? "danger" : "ok"}>
                        <span>
                            {PRODUKSI ? "Produksi" : "Salinan Uji"}
                            <span className="lebar"> · {PRODUKSI ? location.host : "data fiktif"}</span>
                        </span>
                    </Badge>
                    {keadaan === "terbuka" && <Hitung habis={habis} />}
                    {keadaan === "terbuka" && rawat && (
                        <button
                            type="button"
                            className="badge badge--warn zsh__rawat"
                            onClick={() => setTab("z-situs")}
                        >
                            <WrenchIcon aria-hidden="true" />
                            Perawatan nyala
                        </button>
                    )}
                    {tandaLihat}
                    <div className="acts">
                        {letak.tombol}
                        <TampilanSitus onSitus={() => letak.mode === "penuh" && letak.atur("kanan")} />
                        {keadaan === "terbuka" && (
                            <button
                                type="button"
                                className="icon-btn icon-btn--sm"
                                aria-label="Kunci sekarang"
                                onClick={() => void kunci()}
                            >
                                <LockSimpleIcon aria-hidden="true" />
                            </button>
                        )}
                        <button
                            type="button"
                            className="icon-btn icon-btn--sm"
                            aria-label="Tutup panel (Esc)"
                            onClick={tutup}
                        >
                            <XIcon aria-hidden="true" />
                        </button>
                    </div>
                </header>
                {keadaan === "tanya" && (
                    <div className="flex-1 grid place-items-center p-5 overflow-y-auto">
                        <Memuat lagi={periksa} />
                    </div>
                )}
                {(keadaan === "akses" || keadaan === "masuk") && (
                    <Gerbang
                        akses={keadaan === "masuk"}
                        onMasuk={() => {
                            terbuka();
                            kabar("Masuk sebagai ZSH. Tercatat di Audit.");
                        }}
                        onTolak={tolak}
                    />
                )}
                {keadaan === "terkunci" && <Terkunci onBuka={terbuka} onTolak={tolak} />}
                {keadaan === "terbuka" && (
                    <div className="zsh__body">
                        <Tabs label="Panel ZSH" vertical panels tabs={TAB} value={tab} onChange={setTab} />
                        <div
                            className="zsh__main"
                            role="tabpanel"
                            id={`p-${tab}`}
                            aria-labelledby={`t-${tab}`}
                            tabIndex={-1}
                        >
                            {tab === "z-ringkas" && <Ringkas />}
                            {tab === "z-situs" && <Situs />}
                            {tab === "z-db" && <BasisData />}
                            {tab === "z-inspeksi" && (
                                <Inspeksi
                                    onPilih={setMemilih}
                                    onDapat={() => letak.mode === "penuh" && letak.atur("bawah")}
                                />
                            )}
                            {tab === "z-akun" && <AkunZsh />}
                            {tab === "z-log" && <LogZsh />}
                            {tab === "z-kesehatan" && <Kesehatan />}
                            {tab === "z-sistem" && <Sistem />}
                            {tab === "z-terminal" && <Terminal />}
                        </div>
                    </div>
                )}
                {letak.tepi}
                <Dialog
                    open={!!tanya}
                    onClose={() => {
                        tanya?.jawab(false);
                        setTanya(null);
                    }}
                    title={tanya?.judul ?? ""}
                    sub={tanya?.isi}
                    actions={
                        tanya && (
                            <HoldButton
                                label={tanya.tombol}
                                onHeld={() => {
                                    tanya.jawab(true);
                                    setTanya(null);
                                }}
                            />
                        )
                    }
                >
                    {tanya?.sql && <pre className="zsh__pre">{tanya.sql}</pre>}
                    {tanya?.catatan && <p className="small">{tanya.catatan}</p>}
                </Dialog>
                <TanyaKode
                    tanya={tanyaKode}
                    onJawab={(ya) => {
                        if (ya) terbuka();
                        tanyaKode?.jawab(ya);
                        setTanyaKode(null);
                    }}
                    onTolak={tolak}
                />
            </section>
        </Konteks.Provider>
    );
}

function Hitung({ habis }: { habis: number }) {
    const [kini, setKini] = useState(Date.now);
    useEffect(() => {
        const t = setInterval(() => setKini(Date.now()), 1000);
        return () => clearInterval(t);
    }, []);
    const s = Math.min(900, Math.max(0, Math.round((habis - kini) / 1000)));
    return (
        <span className="small zsh__timer" title="Terkunci otomatis">
            <span className="lebar">Terkunci otomatis dalam </span>
            <b className="mono">
                {String(Math.floor(s / 60)).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}
            </b>
        </span>
    );
}

const Galat = ({ isi }: { isi: string }) => (
    <p className="small zsh__err" role="alert">
        <WarningCircleIcon aria-hidden="true" />
        <span>{isi}</span>
    </p>
);
const IsianKode = ({ id, nilai, onUbah }: { id: string; nilai: string; onUbah(v: string): void }) => (
    <input
        id={id}
        className="mono tracking-[0.4em] text-center text-[1.2rem]"
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="000000"
        value={nilai}
        onChange={(e) => onUbah(e.target.value.replace(/\D/g, "").slice(0, 6))}
    />
);

/** Sends one form of the gate and says what was wrong with it. */
function useKirim(aksi: string, onOk: () => void, onTolak: (kode: string) => boolean) {
    const [galat, setGalat] = useState("");
    const [sibuk, setSibuk] = useState(false);
    return {
        galat,
        sibuk,
        setGalat,
        async kirim(isi: Isi): Promise<boolean> {
            setSibuk(true);
            setGalat("");
            const r = await kirim(aksi, isi);
            setSibuk(false);
            if (r.ok) onOk();
            else if (!onTolak(r.kode)) setGalat(pesanZsh(r));
            return r.ok;
        },
    };
}

function Gerbang({ akses, onMasuk, onTolak }: { akses: boolean; onMasuk(): void; onTolak(kode: string): boolean }) {
    const [sandi, setSandi] = useState("");
    const [kode, setKode] = useState("");
    const k = useKirim("masuk", onMasuk, onTolak);
    return (
        <div className="flex-1 grid place-items-center p-5 overflow-y-auto">
            <form
                className="card zsh__gatecard"
                onSubmit={async (e) => {
                    e.preventDefault();
                    if (!sandi) return k.setGalat("Isi kata sandi ZSH.");
                    if (kode.length !== 6) return k.setGalat("Isi 6 angka dari aplikasi autentikator.");
                    await k.kirim({ sandi, kode });
                    setKode("");
                }}
            >
                <h2>
                    <ShieldStarIcon aria-hidden="true" />
                    Masuk sebagai ZSH
                </h2>
                <ol className="zsh__steps">
                    <li data-done={akses || undefined}>
                        {akses ? <CheckCircleIcon aria-hidden="true" /> : <WarningCircleIcon aria-hidden="true" />}
                        <span>
                            <b>Cloudflare Access</b>{" "}
                            <span className="small">
                                {akses
                                    ? "Email pemilik terverifikasi. Bisa dari mana saja, bukan hanya jaringan lab."
                                    : "Belum masuk, atau waktunya habis."}
                            </span>
                        </span>
                    </li>
                    {akses && (
                        <>
                            <li>
                                <div className="fld">
                                    <label htmlFor="zsh-sandi">Kata sandi ZSH</label>
                                    <input
                                        id="zsh-sandi"
                                        type="password"
                                        autoComplete="current-password"
                                        value={sandi}
                                        onChange={(e) => setSandi(e.target.value)}
                                    />
                                </div>
                            </li>
                            <li>
                                <div className="fld">
                                    <label htmlFor="zsh-kode">Kode autentikator (6 angka)</label>
                                    <IsianKode id="zsh-kode" nilai={kode} onUbah={setKode} />
                                </div>
                            </li>
                        </>
                    )}
                </ol>
                {k.galat && <Galat isi={k.galat} />}
                {akses ? (
                    <button
                        type="submit"
                        className="btn btn--primary"
                        disabled={k.sibuk}
                        aria-busy={k.sibuk || undefined}
                    >
                        Masuk
                    </button>
                ) : (
                    <a className="btn btn--primary" href="/zsh" data-astro-reload>
                        Masuk lewat Cloudflare Access
                    </a>
                )}
                <p className="small">Setiap masuk tercatat. Panel terkunci sendiri setelah 15 menit tanpa aktivitas.</p>
            </form>
        </div>
    );
}

function Terkunci({ onBuka, onTolak }: { onBuka(): void; onTolak(kode: string): boolean }) {
    const [kode, setKode] = useState("");
    const k = useKirim("buka", onBuka, onTolak);
    return (
        <div className="flex-1 grid place-items-center p-5 overflow-y-auto">
            <form
                className="card zsh__gatecard"
                onSubmit={async (e) => {
                    e.preventDefault();
                    await k.kirim({ kode });
                    setKode("");
                }}
            >
                <h2>
                    <LockSimpleIcon aria-hidden="true" />
                    Panel Terkunci
                </h2>
                <p className="small">Masukkan kode autentikator untuk lanjut.</p>
                <div className="fld">
                    <label htmlFor="zsh-buka">Kode autentikator</label>
                    <IsianKode id="zsh-buka" nilai={kode} onUbah={setKode} />
                </div>
                {k.galat && <Galat isi={k.galat} />}
                <button
                    type="submit"
                    className="btn btn--primary"
                    disabled={k.sibuk || kode.length !== 6}
                    aria-busy={k.sibuk || undefined}
                >
                    Buka Kunci
                </button>
            </form>
        </div>
    );
}

function TanyaKode({
    tanya,
    onJawab,
    onTolak,
}: {
    tanya: { judul: string; isi: string } | null;
    onJawab(ya: boolean): void;
    onTolak(kode: string): boolean;
}) {
    const [kode, setKode] = useState("");
    const k = useKirim("buka", () => onJawab(true), onTolak);
    const kirimKode = async () => {
        if (kode.length !== 6) return k.setGalat("Isi 6 angka dari aplikasi autentikator.");
        await k.kirim({ kode });
        setKode("");
    };
    return (
        <Dialog
            open={!!tanya}
            onClose={() => {
                setKode("");
                k.setGalat("");
                if (tanya) onJawab(false);
            }}
            title={tanya?.judul ?? ""}
            sub={tanya?.isi}
            actions={
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={k.sibuk}
                    aria-busy={k.sibuk || undefined}
                    onClick={() => void kirimKode()}
                >
                    Aktifkan
                </button>
            }
        >
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    void kirimKode();
                }}
            >
                <div className="fld">
                    <label htmlFor="zsh-segar">Kode autentikator</label>
                    <IsianKode id="zsh-segar" nilai={kode} onUbah={setKode} />
                </div>
            </form>
            {k.galat && <Galat isi={k.galat} />}
        </Dialog>
    );
}
