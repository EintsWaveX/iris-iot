import { bahasaKonten, type Lang } from "../language";
import { simpanBlob } from "../save-file";

/** Saves the module's sketches; one that fails leaves the others. Answers how many came. */
export async function unduhSketsa(info: { modul: number; berkas: { slug: string }[] }, lang: Lang): Promise<number> {
    let n = 0;
    for (const b of info.berkas) {
        try {
            const r = await fetch(`/api/modul/unduh?modul=${info.modul}&berkas=${b.slug}&bahasa=${bahasaKonten(lang)}`);
            if (!r.ok || (r.headers.get("Content-Type") ?? "").includes("json")) continue;
            simpanBlob(
                /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1] ?? b.slug,
                await r.blob(),
            );
            n++;
        } catch {
            /* the next one may work */
        }
    }
    return n;
}
