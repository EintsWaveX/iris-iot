/** Saves a file the browser made itself: every export and download on the site ends here. */
export function simpanBlob(nama: string, blob: Blob): void {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nama;
    document.body.append(a);
    a.click();
    a.remove();
    // Some browsers start the download only after the click has returned.
    setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

export const simpanTeks = (nama: string, isi: string, type = "text/plain") =>
    simpanBlob(nama, new Blob([isi], { type: `${type};charset=utf-8` }));
