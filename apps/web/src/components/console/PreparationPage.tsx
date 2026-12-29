/** /preparation: Persiapan as its own page, one nav link away from anywhere. For asisten only. */
import { useMe } from "../../lib/app";
import type { Lang } from "../../lib/kelas";
import { openSignIn } from "../../lib/signin";
import StateView from "../v2/StateView";
import Persiapan from "./prep/Persiapan";
import { S } from "./strings";
import "./console.css";

export default function PreparationPage({ lang }: { lang: Lang }) {
  const t = S[lang];
  const me = useMe();
  return (
    <div className="v2">
      {me?.role === "asisten" ? (
        <Persiapan lang={lang} me={me} />
      ) : (
        <div className="wrap prep">
          {me === undefined ? (
            <div className="prep__skel" aria-busy="true">
              <span className="sr">{t.loading}</span>
            </div>
          ) : (
            <StateView
              kind="forbidden"
              title={t.forbidden}
              body={t.forbiddenBody}
              action={
                me === null && (
                  <button type="button" className="btn btn--primary" onClick={() => openSignIn()}>
                    {t.signIn}
                  </button>
                )
              }
            />
          )}
        </div>
      )}
    </div>
  );
}
