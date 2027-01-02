/**
 * One place that takes every WebSocket upgrade the server receives and hands it to whoever owns that path
 * (the quiz at /kuis/ws, the live-update hub at /siaran, later the session and exam rooms). Before this each
 * socket feature listened for `upgrade` itself and destroyed what was not its own, so a second feature could
 * not exist beside the first. Here a request nobody claims gets a plain 404, and a handler that throws gets a
 * 500, so no feature can leave a half-open socket behind.
 */
import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { hostGerbang } from "./gerbang/gerbang.js";
import type { Jaga } from "./zsh-jaga.js";

export type Penangan = (req: IncomingMessage, socket: Duplex, head: Buffer) => void | Promise<void>;

export interface Pengarah {
    /** `cocok` is told the request's path and host; the first one that says yes gets the socket. */
    daftar(cocok: (jalur: string, host: string | undefined) => boolean, tangani: Penangan): void;
}

/** Ends a socket with a short plain HTTP answer. */
export function tolakUpgrade(socket: Duplex, status: number, teks: string): void {
    if (socket.destroyed) return;
    socket.write(
        `HTTP/1.1 ${status} ${teks}\r\nConnection: close\r\nContent-Length: 0\r\nCache-Control: no-store\r\n\r\n`,
    );
    socket.destroy();
}

export function buatPengarah(server: Server, jaga?: Pick<Jaga, "periksa" | "soket">): Pengarah {
    const daftar: Array<{ cocok: (j: string, h: string | undefined) => boolean; tangani: Penangan }> = [];

    server.on("upgrade", (req, socket, head) => {
        if (hostGerbang(req.headers.host)) return tolakUpgrade(socket, 404, "Not Found");
        let jalur = "";
        try {
            jalur = new URL(req.url ?? "/", "http://iris.local").pathname;
        } catch {
            return tolakUpgrade(socket, 400, "Bad Request");
        }
        const pemilik = daftar.find((d) => d.cocok(jalur, req.headers.host));
        if (!pemilik) return tolakUpgrade(socket, 404, "Not Found");
        // A socket that errors before the handler answers must not crash the process.
        socket.on("error", () => socket.destroy());
        Promise.resolve()
            .then(async () => {
                // A room is found by its path exactly as written (`cocok` above), so the guard decides on the same.
                const z = await jaga?.periksa(req, jalur);
                if (z?.tolak) return tolakUpgrade(socket, z.tolak.status, "Closed");
                // A socket can write; looking at the site as somebody must not.
                if (z?.lihat) return tolakUpgrade(socket, 403, "Forbidden");
                jaga?.soket(req, socket, jalur);
                return pemilik.tangani(req, socket, head);
            })
            .catch((err) => {
                console.error(`[upgrade] ${jalur} failed:`, err);
                tolakUpgrade(socket, 500, "Internal Server Error");
            });
    });

    return { daftar: (cocok, tangani) => void daftar.push({ cocok, tangani }) };
}
