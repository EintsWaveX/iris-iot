/**
 * The Server page, /servers, /en/servers and /zh/servers. One island: the list of PCs, or with ?id= one PC in its tabs
 * (the site is static; database rows have no build-time routes; the address is lib/server-tab.ts).
 *
 * Every Asisten can open it. Controlling the PC needs the Server right; settings, command output and registering need the
 * full right (lib/hak.ts); the API checks the same rights again.
 */
import { useEffect, useState } from "react";
import { ListChecksIcon } from "@phosphor-icons/react";
import StateView from "../v2/StateView";
import { href, useMe } from "../../lib/app";
import { istimewaKonsol } from "../../lib/konsol";
import type { Lang } from "../../lib/kelas";
import { alamatServer } from "../../lib/server-tab";
import { openSignIn } from "../../lib/signin";
import ServerDetail from "./ServerDetail";
import ServerList from "./ServerList";
import WebUpgrade from "./WebUpgrade";
import type { Bisa } from "./data";
import { S } from "./strings";

export default function ServerCenter({ lang }: { lang: Lang }) {
  const t = S[lang];
  const me = useMe();
  const [id, setId] = useState<number | null>(null);
  // ?dari=persiapan: opened from a readiness check, so the page says what to do and offers the way back.
  const [dari, setDari] = useState<string | null>(null);

  useEffect(() => {
    const read = () => {
      const q = new URLSearchParams(location.search);
      setId(Number(q.get("id")) || null);
      setDari(q.get("dari"));
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  function open(next: number | null) {
    history.pushState(
      null,
      "",
      alamatServer(next, dari ? "siap" : "ring", dari) || location.pathname,
    );
    setId(next);
    window.scrollTo({ top: 0 });
  }

  const isi = () => {
    if (me === undefined) return <StateView kind="loading" title={t.loading} />;
    if (me?.role !== "asisten")
      return (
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
      );
    const badges = me.badges ?? [];
    const istimewa = istimewaKonsol({ badges, tier: me.tier });
    const bisa: Bisa = {
      server: me.hak?.server === true,
      full: me.hak?.full === true,
      istimewa,
      badges,
      admin: me.tier === "admin",
      nim: me.nim,
    };
    return (
      <>
        {dari === "persiapan" && (
          <div className="gbanner srv10__dari" role="status">
            <ListChecksIcon aria-hidden="true" />
            <span>{id ? t.fromPrep : t.fromPrepList}</span>
            <a className="btn btn--small" href={href(lang, "/preparation#server")}>
              {t.backPrep}
            </a>
          </div>
        )}
        {id ? (
          <ServerDetail
            key={id}
            lang={lang}
            id={id}
            bisa={bisa}
            onBack={() => open(null)}
            dari={dari}
          />
        ) : (
          <>
            <ServerList lang={lang} bisa={bisa} dari={dari} onOpen={open} />
            {badges.includes("pencipta") && <WebUpgrade lang={lang} />}
          </>
        )}
      </>
    );
  };

  return (
    <div className="v2">
      <div className="wrap srv10">{isi()}</div>
    </div>
  );
}
