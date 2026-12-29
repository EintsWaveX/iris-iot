/** /schedule: the teaching schedule (v2/Jadwal.tsx). For asisten only. */
import { href, useMe } from "../../lib/app";
import type { Lang } from "../../lib/kelas";
import StateView from "../v2/StateView";
import { J } from "./strings";
import Jadwal from "./v2/Jadwal";
import { JS } from "./v2/jadwalStrings";

export default function SchedulePage({ lang }: { lang: Lang }) {
  const t = J[lang];
  const me = useMe();
  return (
    <div className="v2">
      {me?.role === "asisten" ? (
        <Jadwal lang={lang} me={me} />
      ) : (
        <div className="wrap jad">
          {me === undefined ? (
            <div className="prep__skel" aria-busy="true">
              <span className="sr">{JS[lang].loading}</span>
            </div>
          ) : (
            <StateView
              kind="forbidden"
              title={t.forbiddenH}
              body={t.forbidden}
              action={
                <a className="btn btn--primary" href={href(lang, "/")}>
                  {t.home}
                </a>
              }
            />
          )}
        </div>
      )}
    </div>
  );
}
