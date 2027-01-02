/** The one line the portal on Beranda says about the viewer's own Oprec, and where it leads. The details live on the recruitment side. */
import { dict } from "../../../lib/app";
import type { Lang } from "../../../lib/language";
import { tanggalWib } from "../../../lib/recruitment/gates";
import { alamatBagian } from "../../../lib/recruitment/panel-tab";
import type { BannerResponse } from "../../../lib/recruitment/types";
import { judulAcara } from "../judul";
import { REC } from "../recruitmentStrings";
import { kapanAcara, tgl } from "../waktu";
import { BN } from "./bannerStrings";

const T = dict({
    id: {
        tutup: (h: string) => `Pendaftaran tutup ${h}.`,
        jam: (h: string) => `${h} pukul 23:59 WIB`,
    },
    en: {
        tutup: (h: string) => `Registration closes ${h}.`,
        jam: (h: string) => `${h} at 23:59 WIB`,
    },
});

export function kabarOprec(d: BannerResponse, lang: Lang): { teks: string; ke: string } | null {
    const t = BN[lang];
    const r = REC[lang];
    const kabar = (teks: string, ke = "/recruitment") => ({ teks, ke });
    switch (d.kind) {
        case "none":
            return null;
        case "visitor":
            return d.closes ? kabar(T[lang].tutup(tgl(d.closes, lang))) : null;
        case "praktikan":
            // It closes at the end of the last registration day: say that day.
            return d.closesAt
                ? kabar(
                      T[lang].tutup(
                          T[lang].jam(tgl(tanggalWib(new Date(Date.parse(d.closesAt) - 60_000)).tanggal, lang)),
                      ),
                  )
                : null;
        case "candidate":
            if (d.envelope) return kabar(t.candidate.envelopeTitle);
            if (d.status === "revision") return kabar(t.candidate.revision, "/recruitment?berkas=1");
            if (d.status === "applied") return kabar(t.candidate.applied);
            if (d.status === "accepted") return kabar(t.candidate.accepted);
            return kabar(
                d.next
                    ? `${judulAcara(d.next, lang)}, ${kapanAcara(d.next, lang)}`
                    : t.candidate.stage(r.stage[d.stage]),
            );
        case "cut":
            return kabar(t.cut.title(r.stageShort[d.stage]));
        default: {
            const acara = d.today.map((e) => judulAcara(e, lang)).join(", ");
            if (d.kind === "panitia")
                return kabar(acara ? t.panitia.today(acara) : t.panitia.none, alamatBagian("", "ringkasan"));
            return acara ? kabar(t.asisten.today(acara), alamatBagian("", "kalender")) : null;
        }
    }
}
