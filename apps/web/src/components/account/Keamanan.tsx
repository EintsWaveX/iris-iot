/** Akun, Keamanan: change the password. The old one is checked by sign-in's own rule, so several wrong ones lock signing in as well. */
import { useState, type FormEvent } from "react";
import { LockSimpleIcon } from "@phosphor-icons/react";
import { meChanged, postJson } from "../../lib/app";
import type { Lang } from "../../lib/language";
import PasswordField from "../ui/PasswordField";
import { A } from "./akunStrings";

type Isian = "lama" | "baru" | "ulang";
const KOSONG = { lama: "", baru: "", ulang: "" };

export default function Keamanan({
    lang,
    awal,
    fokus,
}: {
    lang: Lang;
    /** Still on the starting password. */ awal: boolean;
    fokus: boolean;
}) {
    const t = A[lang];
    const [isi, setIsi] = useState(KOSONG);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState<{ di: Isian; teks: string } | null>(null);

    async function simpan(e: FormEvent) {
        e.preventDefault();
        if (busy) return;
        if (isi.baru.length < 8) return setErr({ di: "baru", teks: t.pendek });
        if (isi.baru !== isi.ulang) return setErr({ di: "ulang", teks: t.beda });
        setErr(null);
        setBusy(true);
        const d = await postJson<{ ok: boolean; kode?: string }>("/api/auth/change-password", {
            lama: isi.lama,
            baru: isi.baru,
        }).catch(() => ({ ok: false, kode: "" }));
        setBusy(false);
        if (d.ok) {
            setIsi(KOSONG);
            window.Toast?.show(t.sandiOk, "ok");
            meChanged();
        } else if (d.kode === "terlalu_pendek") setErr({ di: "baru", teks: t.pendek });
        else
            setErr({
                di: "lama",
                teks:
                    d.kode === "tidak_cocok" ? `${t.salah} ${t.pwLock}` : d.kode === "terkunci" ? t.terkunci : t.gagal,
            });
    }
    const kolom = (di: Isian) => ({
        label: t[di],
        value: isi[di],
        onChange: (v: string) => setIsi((x) => ({ ...x, [di]: v })),
        error: err?.di === di ? err.teks : undefined,
        lang,
    });

    return (
        <form className="card akun-sandi" noValidate onSubmit={(e) => void simpan(e)} aria-labelledby="akun-sandi">
            <div className="card__head">
                <div>
                    <h2 id="akun-sandi">{t.pwH}</h2>
                    <p className="small">{t.pwSub}</p>
                </div>
            </div>
            {awal && (
                <p className="gbanner gbanner--warn">
                    <LockSimpleIcon aria-hidden="true" />
                    <span>{t.pwFirst}</span>
                </p>
            )}
            <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-5 desktop:grid-cols-3">
                <PasswordField
                    key={fokus ? "f" : "-"}
                    {...kolom("lama")}
                    autoComplete="current-password"
                    autoFocus={fokus}
                    hint={t.pwLock}
                />
                <PasswordField {...kolom("baru")} autoComplete="new-password" meter />
                <PasswordField {...kolom("ulang")} autoComplete="new-password" />
            </div>
            <button
                type="submit"
                className="btn btn--primary"
                disabled={busy || !isi.lama || !isi.baru || !isi.ulang}
                aria-busy={busy || undefined}
            >
                {t.simpanSandi}
            </button>
        </form>
    );
}
