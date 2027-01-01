/**
 * Sends a file's bytes to a ticket's address (R2 through the relay) and gives the last HTTP status, 0 when nobody answered.
 * A dropped connection or a server fault is tried again, a little later each time; a refusal (4xx: bad ticket, wrong bytes,
 * too large) is not, since it would be refused again. Aborting rejects with an AbortError.
 */
export async function putFile(
    url: string,
    bytes: Uint8Array,
    mime: string,
    o: { tries?: number; signal?: AbortSignal; onPercent?: (percent: number, attempt: number) => void } = {},
): Promise<number> {
    let status = 0;
    for (let attempt = 0; attempt < (o.tries ?? 3); attempt++) {
        if (attempt) await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
        o.signal?.throwIfAborted();
        o.onPercent?.(0, attempt);
        status = await put(url, bytes, mime, (p) => o.onPercent?.(p, attempt), o.signal);
        if (status >= 200 && status < 500) break;
    }
    return status;
}

/** XMLHttpRequest and not fetch: only it reports how much has been sent. */
function put(url: string, bytes: Uint8Array, mime: string, onPercent: (p: number) => void, signal?: AbortSignal) {
    return new Promise<number>((resolve, reject) => {
        const x = new XMLHttpRequest();
        x.open("PUT", url);
        x.setRequestHeader("Content-Type", mime);
        x.upload.onprogress = (e) => {
            if (e.lengthComputable) onPercent(Math.min(99, Math.round((e.loaded / e.total) * 100)));
        };
        x.onload = () => resolve(x.status);
        x.onerror = x.ontimeout = () => resolve(0);
        x.timeout = 5 * 60_000;
        signal?.addEventListener("abort", () => {
            x.abort();
            reject(signal.reason);
        });
        x.send(new Blob([bytes as BlobPart], { type: mime }));
    });
}
