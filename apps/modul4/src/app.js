/* Perburuan LoRa IRIS: the entry point.

   One address for everyone. Roles are told apart inside the page: a
   student types their NIM once, an assistant types the token once, and
   the projector opens ?stage=1. Tabs live in the hash (#buru, #tim,
   #hasil, #asisten) so the back button and a reload keep the
   place. Language is ?lang=id|en|zh or the switch in the bar. */
(function () {
  const { html, render, useEffect, useLayoutEffect, useState } = window.htmPreact;
  const H = window.H;
  const L = H.L;

  const HASH = { hunt: "buru", team: "tim", results: "hasil", mission: "asisten" };
  const BACK = Object.fromEntries(Object.entries(HASH).map(([k, v]) => [v, k]));
  const fromHash = () => BACK[(window.location.hash || "").replace(/^#\/?/, "")] || "hunt"; /* an old #lapisan link lands on Buru */
  const STAGE = new URLSearchParams(window.location.search).get("stage") === "1";
  H.state.route = fromHash();
  const changeRoute = (to) => {
    H.set({ route: to });
    window.scrollTo(0, 0);
  };
  H.go = (k) => {
    if (HASH[k] && window.location.hash !== "#" + HASH[k]) window.location.hash = HASH[k];
    else changeRoute(k);
  };
  window.addEventListener("hashchange", () => changeRoute(fromHash()));

  /* the group a screen shows: your own, or the one an assistant picked */
  H.viewGroup = () => {
    const N = H.net;
    if (N.grup !== null) return N.grup;
    const ids = H.groups();
    return H.state.viewG && ids.includes(H.state.viewG) ? H.state.viewG : ids[0] || 1;
  };
  H.setViewGroup = (g) => H.set({ viewG: g });

  /* "Round over" shows once per round, then the phone can browse again */
  let endedSeen = null;
  H.dismissEnded = () => {
    endedSeen = H.net.frame && H.net.frame.ronde;
  };

  /* Toasts for what matters to this phone: its own group's moments, any
     announcement, and for assistants every claim and call. */
  H.onEvents((evs) => {
    /* the projector shows moments in its own banner */
    if (STAGE) return;
    const N = H.net;
    const mine = N.grup;
    const asisten = N.role === "asisten";
    for (const ev of evs) {
      if (ev.kind === "_ping") {
        const p = ev.ping;
        if (p.dari_id !== N.connId) H.toast(`${asisten && p.grup !== mine ? H.gname(p.grup) + " · " : ""}${p.dari}: ${H.pingText(p.kode)}`, { icon: "chat-circle-dots" });
        continue;
      }
      if (ev.kind === "pengumuman" && N.frame && N.frame.pengumuman) {
        H.toast(N.frame.pengumuman.teks, { icon: "megaphone", ms: 8000 });
        if (navigator.vibrate && H.state.vib) navigator.vibrate([60, 40, 60]);
        continue;
      }
      /* rivalry: being overtaken is news too, not only overtaking */
      if (ev.kind === "salip" && mine !== null && ev.lawan === mine) {
        H.toast(L(`${H.gname(ev.grup)} menyalip kalian. Kejar!`, `${H.gname(ev.grup)} just overtook you. Catch up!`), { tone: "warn", icon: "arrows-left-right" });
        continue;
      }
      const own = mine !== null && ev.grup === mine;
      const forAsisten = asisten && (ev.kind === "klaim" || ev.kind === "panggil");
      if (!own && !forAsisten && ev.kind !== "ditemukan") continue;
      if (own && (ev.kind === "bergabung" || H.didJust(ev.kind))) continue;
      const t = H.eventText(ev);
      if (!t) continue;
      const tone = ev.kind === "tolak" ? "warn" : ev.kind === "ditemukan" || ev.kind === "zona" ? "ok" : undefined;
      H.toast(t, { tone, icon: ev.kind === "ditemukan" ? "flag-checkered" : ev.kind === "klaim" ? "camera" : ev.kind === "panggil" ? "hand-waving" : undefined });
    }
  });

  const Screen = () => {
    H.useStore();
    const N = H.useNet();
    const [down, setDown] = useState(false);
    /* a dropped socket only takes over the screen after 4 seconds, so a
       Wi-Fi blip never flashes an error */
    useEffect(() => {
      if (N.status === "live" || N.status === "connecting") {
        setDown(false);
        return;
      }
      const t = setTimeout(() => setDown(true), 4000);
      return () => clearTimeout(t);
    }, [N.status]);
    /* A QR link carries one person's NIM. A phone that is already signed in
       as somebody else asks before doing anything: switching is a log out and
       a new sign-in, never a silent swap. */
    const [switchTo, setSwitchTo] = useState(null);
    useEffect(() => {
      if (STAGE || !H.urlNim || N.status !== "live" || !N.frame || N.grup === null) return;
      const v = H.urlNim;
      H.urlNim = null;
      if (N.nim === v) return;
      setSwitchTo(v);
    }, [N.status, !!N.frame, N.grup]);
    const doSwitch = async (v) => {
      H.keluar();
      H.set({ reveal: true });
      const r = await H.masuk(v);
      if (r.ok) return;
      H.set({ reveal: false });
      H.toast(L("NIM di tautan itu tidak bisa masuk. Cek NIM-nya di layar masuk.", "The NIM on that link couldn't sign in. Check it on the sign-in screen."), { tone: "warn" });
    };
    const ask = switchTo && html`<${H.Confirm} danger title=${L("Ganti akun?", "Switch account?")} cancelLabel=${L("Tetap di sini", "Stay signed in")} okLabel=${L("Keluar dan ganti", "Log out and switch")} onOk=${() => doSwitch(switchTo)} onClose=${() => setSwitchTo(null)}
      body=${L(`Kamu masuk sebagai ${N.nama || N.nim}. Tautan ini untuk NIM lain. Kalau lanjut, kamu keluar dulu dan akunmu dilepas.`, `You're signed in as ${N.nama || N.nim}. This link is for a different NIM. If you continue, you log out first and your account is released.`)} />`;
    if (STAGE) return html`<${H.Stage} />`;
    if (N.locked) return html`<${H.States} kind="token" />`;
    return html`<${Body} N=${N} down=${down} />${ask}`;
  };
  const Body = ({ N, down }) => {
    /* an open dialog (a claim's photo, a sweep) is not thrown away for a dropped line */
    if (down && !document.querySelector("dialog.dlg[open]")) return html`<${H.States} kind=${N.closeCode === 1001 ? "restart" : "offline"} />`;
    if (!N.frame) return html`<${H.States} kind="connecting" />`;
    if (N.rolled && N.grup === null) return html`<${H.States} kind="rolled" />`;
    const { route, reveal } = H.state;
    const asisten = N.role === "asisten";
    if (route === "mission") return html`<${H.Mission} />`;
    const f = N.frame;
    const ended = f.penghargaan && f.penghargaan.beku && endedSeen !== f.ronde;
    if (ended && route !== "results" && (N.grup !== null || asisten)) return html`<${H.States} kind="ended" />`;
    if (N.grup === null && !asisten) return html`<${H.Join} />`;
    /* just signed in with a NIM: show the group once, until Start Hunting */
    if (N.grup !== null && reveal) return html`<${H.Join} />`;
    if (route === "team") return html`<${H.Team} />`;
    if (route === "results") return html`<${H.Results} />`;
    return html`<${H.Hunt} />`;
  };

  const App = () => {
    const st = H.useStore();
    useLayoutEffect(() => {
      const root = document.documentElement;
      root.lang = st.lang === "zh" ? "zh-Hans" : st.lang;
      root.dataset.theme = st.sun ? "light" : st.theme;
      root.toggleAttribute("data-sun", !!st.sun);
      document.title = H.title(L("Perburuan LoRa", "LoRa Hunt")) + " · IRIS";
    }, [st.lang, st.theme, st.sun]);
    return html`<div class="v2"><${Screen} /><${H.Toasts} /><${H.TipLayer} /></div>`;
  };

  const boot = () => {
    const root = document.getElementById("app");
    root.textContent = "";
    render(html`<${App} />`, root);
    H.startNet();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
