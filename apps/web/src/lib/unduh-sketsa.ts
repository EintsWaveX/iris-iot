import { bahasaKonten, type Lang } from "./kelas";

/** Saves the module's sketches; one that fails leaves the others. Answers how many came. */
export async function unduhSketsa(info: { modul: number; berkas: { slug: string }[] }, lang: Lang): Promise<number> {
    let n = 0;
    for (const b of info.berkas) {
        try {
            const r = await fetch(`/api/modul/unduh?modul=${info.modul}&berkas=${b.slug}&bahasa=${bahasaKonten(lang)}`);
            if (!r.ok || (r.headers.get("Content-Type") ?? "").includes("json")) continue;
            const url = URL.createObjectURL(await r.blob());
            const a = document.createElement("a");
            a.href = url;
            a.download = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1] ?? b.slug;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
            n++;
        } catch {
            /* the next one may work */
        }
    }
    return n;
}
