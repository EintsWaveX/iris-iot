/** One point of the server's last 24 hours (server/health.ts writes them, components/zsh/Kesehatan.tsx draws them). */
export interface HealthPoint {
    t: number;
    /** Percent. */
    cpu: number;
    ram: number;
    /** 95 of 100 answers were at least this fast (ms); null when nobody asked anything. */
    p95: number | null;
    errors: number;
}
export const EVERY_MS = 5 * 60_000;
export const POINTS = 288;
