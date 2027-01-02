/**
 * The address a request really means. One page or call can be written in many ways (`/tp`, `/%74p`, `/tp.html`,
 * `/api/sesi/rekap`), and the guard must decide on what the router will answer, not on how it was written. So this reads
 * an address with the router's own parts: the games host, the rewrites, routes.ts and static.ts.
 */
import { aturKuis } from "./kuis-host.js";
import { dekode, segmenApi } from "./routes.js";
import { jalurBerkas } from "./static.js";

/** `rewrite` is vercel.json's (server/rules.ts). A page comes back without `.html` or `/index`. */
export function routedPath(host: string | undefined, path: string, rewrite: (path: string) => string): string {
    if (path.startsWith("/f/")) return path;
    const quiz = aturKuis(host, path);
    const to = quiz?.jenis === "tulis" ? quiz.path : rewrite(path);
    if (to === "/api" || to.startsWith("/api/")) return ["/api", ...segmenApi(to).map(dekode)].join("/");
    return (jalurBerkas(to) ?? to).replace(/(\/index)?(\.html)?\/?$/, "") || "/";
}
