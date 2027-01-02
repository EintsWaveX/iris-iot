/** /new-password#<token>: a new password through the 30-minute link ZSH made. The token stays in the fragment, so no server log has it. */
import { useEffect, useState, type FormEvent } from "react";
import { dict, postJson } from "../../lib/app";
import type { Lang } from "../../lib/language";
import PasswordField from "../ui/PasswordField";
import StateView from "../ui/StateView";
import { A } from "./akunStrings";

const S = dict({
    id: {
        judul: "Buat Kata Sandi Baru",
        sub: "Untuk masuk sebagai Asisten. Tautan ini berlaku 30 menit dan sekali pakai.",
        simpan: "Simpan Kata Sandi",
        habis: "Tautan Sudah Tidak Berlaku",
        habisIsi: "Tautannya sudah dipakai atau lewat 30 menit. Minta yang baru.",
        jadi: "Kata Sandi Tersimpan",
        jadiIsi: "Masuk dengan NIM dan sandi barumu.",
        masuk: "Masuk",
    },
    en: {
        judul: "Create a New Password",
        sub: "For signing in as an Assistant. This link works for 30 minutes, once.",
        simpan: "Save Password",
        habis: "This Link No Longer Works",
        habisIsi: "It was used already, or is older than 30 minutes. Ask for a new one.",
        jadi: "Password Saved",
        jadiIsi: "Sign in with your NIM and your new password.",
        masuk: "Sign In",
    },
});

export default function SandiBaru({ lang }: { lang: Lang }) {
    const s = S[lang];
    const t = A[lang];
    const [token, setToken] = useState("");
    const [tahap, setTahap] = useState<"isi" | "habis" | "jadi">("isi");
    const [isi, setIsi] = useState({ baru: "", ulang: "" });
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState<{ di: "baru" | "ulang"; teks: string } | null>(null);
    useEffect(() => {
        const k = location.hash.slice(1);
        setToken(k);
        if (!k) setTahap("habis");
    }, []);

    async function simpan(e: FormEvent) {
        e.preventDefault();
        if (busy) return;
        if (isi.baru.length < 8) return setErr({ di: "baru", teks: t.pendek });
        if (isi.baru !== isi.ulang) return setErr({ di: "ulang", teks: t.beda });
        setErr(null);
        setBusy(true);
        const d = await postJson<{ ok: boolean; kode?: string }>("/api/auth/atur-ulang", {
            token,
            password: isi.baru,
        }).catch(() => ({ ok: false, kode: "" }));
        setBusy(false);
        if (d.ok) setTahap("jadi");
        else if (d.kode === "tautan_habis") setTahap("habis");
        else setErr({ di: "baru", teks: d.kode === "terlalu_pendek" ? t.pendek : t.gagal });
    }
    if (tahap !== "isi")
        return (
            <div className="wrap">
                <StateView
                    kind={tahap === "jadi" ? "empty" : "error"}
                    title={tahap === "jadi" ? s.jadi : s.habis}
                    body={tahap === "jadi" ? s.jadiIsi : s.habisIsi}
                    action={
                        tahap === "jadi" ? (
                            <a className="btn btn--primary" href={lang === "id" ? "/login" : `/${lang}/login`}>
                                {s.masuk}
                            </a>
                        ) : undefined
                    }
                />
            </div>
        );
    const kolom = (di: "baru" | "ulang") => ({
        label: t[di],
        value: isi[di],
        onChange: (v: string) => setIsi((x) => ({ ...x, [di]: v })),
        error: err?.di === di ? err.teks : undefined,
        lang,
    });
    return (
        <form className="card akun-sandi akun-baru" noValidate onSubmit={(e) => void simpan(e)}>
            <div>
                <h1>{s.judul}</h1>
                <p className="small">{s.sub}</p>
            </div>
            <PasswordField {...kolom("baru")} autoComplete="new-password" meter autoFocus />
            <PasswordField {...kolom("ulang")} autoComplete="new-password" />
            <button
                type="submit"
                className="btn btn--primary"
                disabled={busy || !isi.baru || !isi.ulang}
                aria-busy={busy || undefined}
            >
                {s.simpan}
            </button>
        </form>
    );
}
