import { SITE_HOSTS } from "./hosts.js";

// ---------- Identity ----------

export const SITE_URL = `https://${SITE_HOSTS[0]}`;

/** Official channels; an empty value keeps that line off the page */
export const LAB_CONTACT = {
    email: "",
    instagram: "iris__laboratory",
};

/** How long practicum records are kept: one semester (src/lib/retention.ts) */
export const RETENTION_MONTHS = 6;

/** How long the encrypted nightly backups keep a copy in R2 (the bucket's own rule; apps/web/deploy/backup.sh writes them) */
export const BACKUP_DAYS = 30;

export function instagramUrl(): string {
    const handle = LAB_CONTACT.instagram.replace(/^@/, "");
    return handle ? `https://www.instagram.com/${handle}/` : "";
}
