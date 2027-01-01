/** Kehadiran of the event that runs now, beside Ringkasan. */
import type { Lang } from "../../../lib/kelas";
import type { RecEvent } from "../../../lib/recruitment/types";
import Drawer from "../../v2/Drawer";
import { judulAcara } from "../judul";
import { S2 } from "../s2Strings";
import { kapanAcara } from "../waktu";
import Kehadiran from "./Kehadiran";

export default function AttendanceDrawer({
    lang,
    event,
    onClose,
}: {
    lang: Lang;
    event: RecEvent;
    onClose: () => void;
}) {
    return (
        <div className="v2">
            <Drawer
                open
                onClose={onClose}
                lang={lang}
                title={S2[lang].attend.title(judulAcara(event, lang))}
                sub={[kapanAcara(event, lang), event.place].filter(Boolean).join(" · ")}
            >
                <Kehadiran lang={lang} event={event} />
            </Drawer>
        </div>
    );
}
