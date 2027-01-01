/** What the marks in the week mean. */
import type { Lang } from "../../../lib/kelas";
import Dialog from "../../v2/Dialog";
import { J } from "../strings";
import { JS } from "./jadwalStrings";
import Kode from "./Kode";

export default function Keterangan({ lang, onClose }: { lang: Lang; onClose: () => void }) {
    const t = J[lang];
    const v = JS[lang];
    const l = v.legend;
    return (
        <Dialog open onClose={onClose} title={t.legend} size="wide" lang={lang}>
            <dl className="leg7">
                <div>
                    <dt>
                        <Kode g={1}>KAR</Kode>
                    </dt>
                    <dd>{l.code}</dd>
                </div>
                <div>
                    <dt>
                        <Kode g={1} saya>
                            KAR
                        </Kode>
                    </dt>
                    <dd>{l.me}</dd>
                </div>
                <div>
                    <dt>
                        <Kode g={4} cara="izin">
                            KRM
                        </Kode>
                        <Kode g={4} cara="sub">
                            BAR
                        </Kode>
                    </dt>
                    <dd>{l.izin}</dd>
                </div>
                <div>
                    <dt>
                        <Kode g={3} cara="lepas">
                            MAE
                        </Kode>
                        <Kode g={3} cara="vol">
                            CAD
                        </Kode>
                    </dt>
                    <dd>{l.lepas}</dd>
                </div>
                <div>
                    <dt>
                        <span className="badge">{t.inter}</span>
                    </dt>
                    <dd>{l.inter}</dd>
                </div>
                <div>
                    <dt>
                        <span className="badge badge--warn">{t.soon}</span>
                    </dt>
                    <dd>{l.segera}</dd>
                </div>
                <div>
                    <dt>
                        <span className="badge badge--muted">{v.libur(false)}</span>
                    </dt>
                    <dd>{l.libur}</dd>
                </div>
                <div>
                    <dt>
                        <span className="c7__none">
                            <i data-tone="oranye" />
                            <i data-tone="merah" />
                            {v.none}
                        </span>
                    </dt>
                    <dd>{l.none}</dd>
                </div>
                <div>
                    <dt>
                        <span className="badge">{t.fit}</span>
                        <span className="badge">{t.a24}</span>
                    </dt>
                    <dd>{l.tag}</dd>
                </div>
            </dl>
        </Dialog>
    );
}
