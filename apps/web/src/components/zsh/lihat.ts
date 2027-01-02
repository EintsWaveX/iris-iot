/** Who the site is being read as. The cookie that does it cannot be read by a page, so every tab learns it from here. */
const KUNCI = "zsh-lihat";
const LAMA_MS = 30 * 60_000; // LIHAT_MENIT, api/_lib/zsh/view-as.ts

export const simpanLihat = (nama: string): void =>
    localStorage.setItem(KUNCI, JSON.stringify({ nama, sampai: Date.now() + LAMA_MS }));
export const hapusLihat = (): void => localStorage.removeItem(KUNCI);
export function sedangLihat(): { nama: string; sampai: number } | null {
    try {
        const l = JSON.parse(localStorage.getItem(KUNCI) ?? "null") as {
            nama: string;
            sampai: number;
        } | null;
        return l && l.sampai > Date.now() ? l : null;
    } catch {
        return null;
    }
}
