/** The terminal's fixed list of commands. It only names one of ZSH's own actions; nothing here runs anything. */
type Perintah =
    | { p: "help" | "db tables" | "backup now" | "log tail" }
    | { p: "db q"; sql: string }
    | { p: "user find"; cari: string }
    | { p: "user reset"; kode: string }
    | { p: "flag"; nama: string; nyala: boolean };

export const BANTUAN =
    "help · db tables · db q <SELECT …> · user find <teks> · user reset <kode> · flag <NAMA> on|off · backup now · log tail · clear";

export function uraiPerintah(teks: string): Perintah | { galat: "tidak_dikenal" | "hanya_select" } {
    const t = teks.trim();
    const rapi = t.replace(/\s+/g, " ");
    if (rapi === "help" || rapi === "db tables" || rapi === "backup now" || rapi === "log tail") return { p: rapi };
    let m = /^db\s+q\s+([\s\S]+)$/.exec(t);
    if (m) return /^(select|with)\b/i.test(m[1]) ? { p: "db q", sql: m[1] } : { galat: "hanya_select" };
    if ((m = /^user find ([^;&|`$]{1,60})$/.exec(rapi))) return { p: "user find", cari: m[1] };
    if ((m = /^user reset ([A-Za-z0-9]{1,20})$/.exec(rapi))) return { p: "user reset", kode: m[1].toUpperCase() };
    if ((m = /^flag ([A-Za-z_]{1,40}) (on|off)$/.exec(rapi)))
        return { p: "flag", nama: m[1].toUpperCase(), nyala: m[2] === "on" };
    return { galat: "tidak_dikenal" };
}
