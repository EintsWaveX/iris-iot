/**
 * What ZSH never shows or writes: neither of its two database logins has any right on these columns
 * (deploy/zsh-peran.sql grants the rest, a test keeps the two lists the same).
 */
export const TERSEMBUNYI: Record<string, readonly string[]> = {
    asisten: ["password_hash"],
    // The PC console's ticket is among them.
    perintah: ["argumen"],
    rec_account: ["pass_hash", "klaim_hash"],
    // What a CaAs signs in with.
    rec_candidate: ["kode"],
    // With it every CaAs' draw of questions can be worked out.
    rec_exam_config: ["salt"],
    seelabs_akses: ["segel", "sidik_kunci"],
    seelabs_giliran: ["kunci"],
    seelabs_tugas: ["token"],
    // hotspot holds the network's password.
    server: ["agen_kunci_hash", "daftar_token_hash", "hotspot"],
    zsh_masuk: ["token_hash"],
};

/** Records: ZSH reads them and cannot change them. It may only add to audit_zsh. */
export const HANYA_BACA: readonly string[] = ["audit", "audit_zsh", "zsh_masuk"];
