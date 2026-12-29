/* Perburuan LoRa IRIS, part 1: what the game's words and numbers mean, the
   shell around every screen, signing in, Buru and Tim.

   The rules are the server's (frame.model): each group hunts its own beacon,
   groups are compared only by the share of their own distance closed or by
   finish time (never raw RSSI), and the claim opens only at Membara. */
(function () {
  const { html, useState, useEffect, useRef } = window.htmPreact;
  const H = window.H;
  const { L, Icon, Btn, IconBtn, Badge } = H;

  /* ------------------------------------------------ the game's words */
  /* hottest first, like model.tangga: the metres each step starts under */
  H.LADDER = [
    { k: "membara", l: ["Membara", "Burning"], tone: "danger" },
    { k: "panas", l: ["Panas", "Hot"], tone: "warn" },
    { k: "hangat", l: ["Hangat", "Warm"], tone: "warn" },
    { k: "sejuk", l: ["Sejuk", "Cool"], tone: "accent" },
    { k: "dingin", l: ["Dingin", "Cold"], tone: "muted" },
  ];
  const step = (k) => H.LADDER.find((x) => x.k === k);
  const rules = () => H.net.frame.model.aturan;
  const under = (i) => H.net.frame.model.tangga[i];
  H.heatLabel = (k) => (k === "menang" ? L("Ketemu", "Found") : step(k) ? L(...step(k).l) : L("Hilang", "Lost"));
  H.HeatBadge = ({ k }) => html`<${Badge} tone=${k === "menang" ? "ok" : step(k) && step(k).tone}>${H.heatLabel(k)}</${Badge}>`;
  H.ROLES = {
    pemandu: { l: ["Pemandu", "Navigator"], d: ["Memegang papan hunter, membaca sonar, memimpin sapuan.", "Holds the hunter board, reads the sonar, leads the sweep."], i: "compass" },
    pengintai: { l: ["Pengintai", "Scout"], d: ["Mencari tempat persembunyian, memotret, mengajukan klaim.", "Scouts hiding spots, takes the photo, files the claim."], i: "binoculars" },
    operator: { l: ["Operator Radio", "Radio Operator"], d: ["Mengawasi SNR, paket hilang dan delay tautan.", "Watches SNR, lost packets and link delay."], i: "broadcast" },
  };
  const PINGS = [
    { k: "ke_sini", l: ["Ke Sini", "Over Here"], i: "map-pin" },
    { k: "naik", l: ["Sinyal Naik", "Signal Rising"], i: "arrow-up" },
    { k: "tunggu", l: ["Tunggu", "Hold On"], i: "pause" },
    { k: "cek_klaim", l: ["Cek Klaim", "Check Claim"], i: "camera" },
  ];
  H.pingText = (k) => {
    const p = PINGS.find((x) => x.k === k);
    return p ? L(...p.l) : k;
  };
  const SYNC = { 1: "0xF1", 2: "0xF2", 3: "0xF3", 4: "0xF4", 5: "0xF5" };
  H.gfull = (g) => `${H.kelompok(g)} · ${H.gname(g)}`;
  /* the heat a group shows: found, or the server's step */
  H.heatOf = (row) => (!row ? "hilang" : row.status === "menang" ? "menang" : row.heat || "hilang");
  H.closedOf = (row) => (!row ? 0 : Math.round((row.kemajuan || 0) * 100));
  const metres = (v) => (v < 10 ? H.fmt(v, 1) : H.fmt(v));
  const seconds = (v) => H.fmt(v, Number.isInteger(v) ? 0 : 1);
  /* the clock face of facing i of 8, starting at 12 */
  const clockText = (i) => (i === 0 ? "12" : H.fmt(i * 1.5, i % 2));

  /* ------------------------------------------------ the shell */
  /* The way back to the practicum site, on the Module 4 page in the language
     picked here. On the lab's own Wi-Fi there is no site to go back to. */
  const practicum = () => {
    const st = H.state;
    return /^hunt\./.test(location.hostname) ? `${location.protocol}//${location.host.slice(5)}${st.lang === "id" ? "" : "/" + st.lang}/modules/4` : null;
  };
  const Look = () => {
    const st = H.useStore();
    return html`<${H.Seg} value=${st.sun ? "sun" : st.theme} onChange=${(v) => H.set(v === "sun" ? { sun: true } : { sun: false, theme: v })} label=${L("Tampilan", "Look")}
      items=${[{ v: "dark", l: L("Gelap", "Dark"), icon: "moon" }, { v: "light", l: L("Terang", "Light"), icon: "sun" }, { v: "sun", l: L("Terik", "Bright Sun"), icon: "lightning" }]} />`;
  };
  const Lang = ({ class: klass }) => {
    const st = H.useStore();
    return html`<${H.Seg} class=${klass} value=${st.lang} onChange=${(lang) => H.set({ lang })} label=${L("Bahasa", "Language")} items=${H.LANGS} />`;
  };
  /* everything personal in one place: the account, how the page looks and sounds */
  const Settings = ({ onLogout }) => {
    const st = H.useStore();
    const N = H.useNet();
    const asisten = N.role === "asisten";
    const back = practicum();
    const awake = H.awakeBy();
    return html`<${H.Menu} icon="gear-six" label=${L("Menu", "Menu")}>${(close) => html`
      ${(N.grup !== null || asisten) && html`<p class="hn-menu__who"><b>${N.nama || L("Asisten", "Assistant")}</b><span class="small">${N.grup !== null ? H.gfull(N.grup) : L("Masuk sebagai asisten", "Signed in as an assistant")}</span></p>
        <${H.MenuItem} icon="sign-out" onClick=${() => { close(); onLogout(); }}>${L("Keluar", "Log Out")}</${H.MenuItem}>`}
      <div class="menu11__form">
        <${Look} />
        ${!st.sun && html`<span class="small">${L("Pilih Terik kalau berburu di bawah matahari.", "Pick Bright Sun when you hunt in the sun.")}</span>`}
        <${H.Switch} on=${st.sound} onChange=${(v) => (v ? H.unlockSound() : H.set({ sound: false }))}>${L("Suara Geiger", "Geiger sound")}</${H.Switch}>
        <span class="small">${L("Bunyi makin cepat saat makin dekat. Layar tidak perlu dilihat terus.", "Ticks faster as you get closer, so you don't have to watch the screen.")}</span>
        <${H.Switch} on=${st.vib} onChange=${(vib) => H.set({ vib })}>${L("Getar", "Vibrate")}</${H.Switch}>
        <${Lang} class="hn-hp" />
        ${awake !== "lock" && html`<span class="small">${awake === "video" ? L("Layar dijaga tetap menyala dengan cara cadangan. Kalau layar tetap padam, matikan kunci layar otomatis sebentar.", "The screen is kept on with a backup method. If it still locks, turn off auto-lock for a while.") : L("Browser tidak mengizinkan layar tetap menyala di jaringan ini. Matikan kunci layar otomatis sebentar.", "The browser won't keep the screen on on this network. Turn off auto-lock for a while.")}</span>`}
      </div>
      ${back && html`<${H.MenuItem} icon="arrow-left" href=${back}>${L("Kembali ke Praktikum", "Back to Practicum")}</${H.MenuItem}>`}
      ${!asisten && html`<${H.MenuItem} icon="shield-check" onClick=${() => { close(); H.go("mission"); }}>${L("Buka Ruang Kendali Asisten", "Open Assistant Mission Control")}</${H.MenuItem}>`}`}</${H.Menu}>`;
  };
  const TABS = [
    { k: "hunt", l: ["Buru", "Hunt"], i: "target" },
    { k: "team", l: ["Tim", "Team"], i: "users", member: true },
    { k: "results", l: ["Hasil", "Results"], i: "trophy" },
    { k: "mission", l: ["Ruang Kendali", "Mission Control"], i: "shield-check", asisten: true },
  ];
  /* tab: the tab we are on, or nothing for a screen that stands alone */
  H.Shell = ({ tab, children }) => {
    const st = H.useStore();
    const N = H.useNet();
    const [out, setOut] = useState(false);
    const asisten = N.role === "asisten";
    const member = N.grup !== null;
    const f = N.frame;
    const live = N.status === "live";
    /* what an asisten must look at: claims waiting and groups calling */
    const waiting = asisten && f ? f.antrian.length + Object.keys(f.panggil).length : 0;
    return html`<div class="hn">
      <header class="hn-top">
        <div class="hn-top__id"><img src=${H.LOGO} alt="IRIS" /><span><b>${H.T("Perburuan LoRa", "LoRa Hunt")}</b>
          <span class="small">${f && f.sesi_sisa != null ? L(`Modul 4 · sisa ${Math.ceil(f.sesi_sisa / 60)} menit`, `Module 4 · ${Math.ceil(f.sesi_sisa / 60)} minutes left`) : H.modul(4)}</span></span></div>
        <span class="hn-net" role="status" data-off=${live ? undefined : ""}><i></i><span>${live ? L("Tersambung", "Connected") : L("Menyambung ulang", "Reconnecting")}</span></span>
        ${member && html`<${IconBtn} icon=${st.sound ? "speaker-high" : "speaker-slash"} label=${L("Suara", "Sound")} pressed=${!!st.sound} onClick=${() => (st.sound ? H.set({ sound: false }) : H.unlockSound())} />`}
        ${document.fullscreenEnabled && html`<${IconBtn} class="hn-lebar" icon="corners-out" label=${H.T("Layar penuh", "Full screen")} onClick=${() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())} />`}
        <${Settings} onLogout=${() => setOut(true)} />
        <${Lang} class="hn-lebar" />
      </header>
      ${tab && f && f.pengumuman && html`<p class="hn-ann" role="status"><${Icon} n="megaphone" /><span><b>${L("Asisten:", "Assistant:")}</b> ${f.pengumuman.teks}</span></p>`}
      ${tab && html`<nav class="hn-nav" aria-label=${L("Perburuan", "Hunt")}>${TABS.filter((t) => (!t.asisten || asisten) && (!t.member || member)).map((t) => html`<button type="button" aria-current=${tab === t.k ? "page" : undefined} onClick=${() => H.go(t.k)}><${Icon} n=${t.i} /><span>${L(...t.l)}</span>${t.asisten && waiting > 0 && html`<b class="n" aria-label=${L(`${waiting} menunggu`, `${waiting} waiting`)}>${waiting}</b>`}</button>`)}</nav>`}
      <main class=${"hn-main" + (tab ? "" : " hn-main--mid")}>${children}</main>
      ${out && html`<${H.Confirm} danger title=${L("Keluar?", "Log out?")} okLabel=${L("Keluar", "Log Out")} onOk=${H.keluar} onClose=${() => setOut(false)}
        body=${asisten ? L("NIM-mu dilepas dan akses asisten di ponsel ini hilang. Masuk lagi dengan NIM, atau pakai token untuk jadi asisten.", "Your NIM is released and assistant access on this phone ends. Sign back in with your NIM, or use the token to be an assistant again.") : L("NIM-mu dilepas, jadi bisa dipakai di ponsel lain. Kamu bisa masuk lagi dengan NIM selama sesi masih berjalan.", "Your NIM is released, so it can be used on another phone. You can sign back in with your NIM while the session is still running.")} />`}
    </div>`;
  };

  /* ------------------------------------------------ pieces */
  /* the standings the projector uses too: found groups first by finish time,
     then the rest by the whole percent of their own distance closed, ties by
     group number, so rows don't swap on noise */
  H.standings = (rows) =>
    rows.slice().sort((a, b) => (b.status === "menang") - (a.status === "menang") || (a.status === "menang" ? (a.durasi || 0) - (b.durasi || 0) : H.closedOf(b) - H.closedOf(a)) || a.grup - b.grup);
  H.RaceRow = ({ r, place, ...rest }) => html`<li ...${rest}><span class="mono">${place}</span>
    <span class="hn-race__n" style=${`--len:${H.gname(r.grup).length}`}><b>${H.gname(r.grup)}</b><span class="small">${H.kelompok(r.grup)}</span></span>
    <${H.Bar} p=${r.status === "menang" ? 100 : H.closedOf(r)} label=${L("Jarak tertutup", "Distance closed")} />
    <span class="mono">${r.status === "menang" ? H.ms(r.durasi) : H.closedOf(r) + "%"}</span><${H.HeatBadge} k=${H.heatOf(r)} /></li>`;
  const Race = ({ g }) => {
    const order = H.standings(H.net.frame.grup);
    const at = order.findIndex((r) => r.grup === g);
    if (at < 0 || order.length < 2) return null;
    const me = order[at];
    const ahead = order[at - 1];
    const behind = order[at + 1];
    const gap = (a, b) => H.closedOf(a) - H.closedOf(b);
    const line =
      me.status === "menang" ? L("Beacon ketemu", "Beacon found")
      : ahead && ahead.status === "menang" ? L(`${H.gname(ahead.grup)} sudah ketemu`, `${H.gname(ahead.grup)} has found it`)
      : ahead && gap(ahead, me) === 0 ? L(`Sejajar dengan ${H.gname(ahead.grup)}`, `Level with ${H.gname(ahead.grup)}`)
      : ahead ? L(`${H.gname(ahead.grup)} di depan ${gap(ahead, me)}%`, `${H.gname(ahead.grup)} is ${gap(ahead, me)}% ahead`)
      : L(`Kalian memimpin, ${H.gname(behind.grup)} ${gap(me, behind)}% di belakang`, `You're leading, ${H.gname(behind.grup)} is ${gap(me, behind)}% behind`);
    return html`<${H.Card} class="hn-race" title=${L("Perlombaan", "The race")} sub=${L(`#${at + 1} dari ${order.length}`, `#${at + 1} of ${order.length}`) + " · " + line}>
      <ol>${order.map((r, i) => html`<${H.RaceRow} key=${r.grup} r=${r} place=${i + 1} class=${r.grup === g ? "is-me" : undefined} />`)}</ol>
      <p class="small">${L("Tiap kelompok memburu beaconnya sendiri, jadi yang dibandingkan jarak tertutup, bukan RSSI.", "Each group hunts its own beacon, so the distance closed is compared, never RSSI.")}</p>
    </${H.Card}>`;
  };
  /* RSSI gives a distance, never a direction. Only a sweep of the last 3
     minutes knows one, on its own clock: 12 is where the sweeper started. */
  const SWEEP_FRESH_SEC = 180;
  const Direction = ({ g }) => {
    const f = H.net.frame;
    const sw = f.sapuan[g];
    const age = sw ? Math.max(0, f.berjalan - sw.t) : Infinity;
    const at = age <= SWEEP_FRESH_SEC ? (sw.terkuat * Math.PI) / 4 - Math.PI / 2 : null;
    const ago = age < 60 ? L("barusan", "just now") : L(`${Math.floor(age / 60)} menit lalu`, `${Math.floor(age / 60)} min ago`);
    return html`<div class="hn-dir"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="28" />
        ${at !== null && html`<path d=${`M30 30L${30 + 19 * Math.cos(at)} ${30 + 19 * Math.sin(at)}`} />`}
        ${[["12", 30, 6], ["3", 54, 30], ["6", 30, 54], ["9", 6, 30]].map(([t, x, y]) => html`<text x=${x} y=${y}>${t}</text>`)}</svg>
      <span class="small">${at !== null ? L(`arah terkuat jam ${clockText(sw.terkuat)}, ${ago}`, `strongest at ${clockText(sw.terkuat)} o'clock, ${ago}`) : L("arah belum diketahui", "direction unknown")}</span></div>`;
  };
  const Heat = ({ g, row, heat, onSweep, onDetails }) => {
    const f = H.net.frame;
    const lost = heat === "hilang" || row.jarak_dekat == null;
    return html`<section class="card hn-heat" data-h=${heat}>
      <div class="hn-heat__h"><div>
        <p class="eyebrow">${H.gfull(g)}</p>
        <p class="hn-heat__lv"><i></i>${H.heatLabel(heat)}</p>
        <p class="hn-heat__m mono">${lost ? L("Tidak ada paket", "No packets") : L(`${metres(row.jarak_dekat)} sampai ${metres(row.jarak_jauh)} m`, `${metres(row.jarak_dekat)} to ${metres(row.jarak_jauh)} m`).replace(/ m$/, "\u00a0m")}</p>
        <p class="small">${lost ? L(`${rules().hening} detik tanpa paket. Kembali ke tempat terakhir sinyalnya kuat.`, `${rules().hening} seconds without a packet. Go back to where the signal was last strong.`) : L("perkiraan jarak dari RSSI halus", "estimated distance from the smoothed RSSI")}</p>
      </div>${heat !== "menang" && html`<${Direction} g=${g} />`}</div>
      <p class="hn-closed"><span class="small">${L("Jarak tertutup", "Distance closed")}</span><${H.Bar} p=${H.closedOf(row)} label=${L("Jarak tertutup", "Distance closed")} /><b class="mono">${H.closedOf(row)}%</b></p>
      <ol class="hn-ladder" aria-label=${L("Tingkat panas", "Heat ladder")}>${H.LADDER.map((s, i) => html`<li data-h=${s.k} aria-current=${s.k === heat ? "step" : undefined}><b>${L(...s.l)}</b> <span class="small">${s.k === "dingin" ? "> " : "< "}${under(Math.min(i, 3))} m</span></li>`).reverse()}</ol>
      <div class="acts">${onSweep && heat !== "menang" && html`<${Btn} icon="arrows-clockwise" onClick=${onSweep}>${L("Sapuan 8 arah", "8-facing sweep")}</${Btn}>`}<${Btn} kind=${onSweep ? "ghost" : undefined} onClick=${onDetails}>${L("Detail", "Details")}</${Btn}></div>
    </section>`;
  };

  /* Hold to claim, for as long as the rules say. */
  const HoldClaim = ({ armed, onDone }) => {
    const [held, setHeld] = useState(false);
    const timer = useRef(0);
    const full = useRef(false);
    const end = () => {
      clearTimeout(timer.current);
      timer.current = 0;
      full.current = false;
      setHeld(false);
    };
    useEffect(() => end, []);
    useEffect(() => {
      if (!armed) end();
    }, [armed]);
    const start = (byKey) => {
      if (timer.current) return;
      setHeld(true);
      timer.current = setTimeout(() => {
        if (navigator.vibrate && H.state.vib) navigator.vibrate(40);
        /* a key still down would press the button the dialog focuses: open once it is let go */
        if (byKey) return void (full.current = true);
        end();
        onDone();
      }, rules().tahan * 1000);
    };
    /* let go early: say how, so a tap never looks broken */
    const stop = () => {
      if (full.current) {
        end();
        return onDone();
      }
      if (timer.current) H.toast(L("Tahan terus sampai garisnya penuh.", "Keep holding until the bar is full."), { tone: "warn" });
      end();
    };
    const key = (e, f) => (e.key === " " || e.key === "Enter") && (e.preventDefault(), e.repeat || f());
    return html`<button type="button" class="hn-hold" disabled=${!armed} data-held=${held ? "" : undefined} style=${`--d:${rules().tahan}s`}
      onPointerDown=${(e) => { e.target.setPointerCapture(e.pointerId); start(); }} onPointerUp=${stop} onPointerCancel=${stop} onContextMenu=${(e) => e.preventDefault()}
      onKeyDown=${(e) => key(e, () => start(true))} onKeyUp=${(e) => key(e, stop)} onBlur=${end}><i></i><span><${Icon} n="camera" />${L("Tahan untuk Klaim", "Hold to Claim")}</span></button>`;
  };
  const Claim = ({ g, row, heat, member, onClaim }) => {
    const [seenReject, setSeenReject] = useState(0);
    const card = (title, tone, badge, body) => html`<${H.Card} class="hn-claim" title=${title} action=${badge && html`<${Badge} tone=${tone}>${badge}</${Badge}>`}>${body}</${H.Card}>`;
    if (row.status === "menang") {
      const delay = H.avgDelay(g);
      const figs = [[L("Waktu ketemu", "Finish time"), H.ms(row.durasi)], [L("Urutan", "Place"), "#" + row.rank], [L("Paket diterima", "Packets received"), H.fmt(row.diterima)], [L("Rata-rata delay", "Average delay"), delay == null ? "·" : `${H.fmt(delay)} ms`]];
      return card(L("Beacon ketemu!", "Beacon found!"), "ok", L("Ketemu", "Found"), html`<dl class="figs">${figs.map(([l, v]) => html`<div><dt>${l}</dt><dd class="mono">${v}</dd></div>`)}</dl>
        <${Btn} kind="primary" iconEnd="arrow-right" onClick=${() => H.go("results")}>${L("Lihat hasil", "See the results")}</${Btn}>`);
    }
    if (row.status === "menunggu") return card(L("Klaim dikirim", "Claim sent"), "accent", L("Dicek", "In review"), html`<p>${L("Asisten sedang mengecek klaim kalian. Tetap di dekat beacon.", "An assistant is checking your claim. Stay near the beacon.")}</p>`);
    if (row.status === "ditolak" && seenReject !== row.klaim_ke)
      return card(L("Klaim ditolak", "Claim turned down"), "danger", L("Ditolak", "Turned down"), html`<p>${L(`Alasan dari asisten: ${row.tolak_alasan || "tanpa alasan"}`, `The assistant's reason: ${row.tolak_alasan || "no reason given"}`)}</p>
        ${member && html`<${Btn} icon="arrow-clockwise" onClick=${() => setSeenReject(row.klaim_ke)}>${L("Klaim lagi", "Claim again")}</${Btn}>`}`);
    if (!member) return card(L("Klaim", "Claim"), "muted", L("Belum ada", "None yet"), html`<p>${L("Kelompok ini belum mengklaim.", "This group has not claimed yet.")}</p>`);
    const open = !!row.calon;
    return card(L("Klaim", "Claim"), open ? "danger" : "muted", open ? L("Terbuka", "Open") : L("Belum terbuka", "Not open yet"), html`
      <p>${open ? L(`Tahan ${seconds(rules().tahan)} detik, lalu foto beaconnya di tempatnya.`, `Hold for ${seconds(rules().tahan)} seconds, then photograph the beacon where it is.`) : L(`Klaim terbuka di Membara, di bawah ${under(0)} m.`, `The claim opens at Burning, under ${under(0)} m.`)}
        ${!open && step(heat) && heat !== "membara" && L(` Kalian di ${H.heatLabel(heat)}: ikuti arah terkuat dari sapuan.`, ` You are at ${H.heatLabel(heat)}: follow the strongest facing of a sweep.`)}</p>
      <${HoldClaim} armed=${open} onDone=${onClaim} />`);
  };

  /* ------------------------------------------------ joining */
  /* v1's start hours, for the "no session yet" sentence before any frame names one */
  const SLOTS = ["06:30", "09:30", "12:30", "15:30"];
  const Center = ({ children, ...rest }) => html`<${H.Shell}><section class="card hn-form" ...${rest}>${children}</section></${H.Shell}>`;
  const AsistenLink = () => html`<${Btn} kind="ghost" onClick=${() => H.go("mission")}>${L("Saya asisten", "I'm an assistant")}</${Btn}>`;
  const SignIn = () => {
    const N = H.useNet();
    const [nim, setNim] = useState(N.nim || "");
    const [err, setErr] = useState(null);
    const [busy, setBusy] = useState(false);
    const noSession = N.frame.sesi == null;
    const why = err || (N.problem && N.problem.kode);
    const wait = N.problem && N.problem.tunggu ? Math.ceil(N.problem.tunggu / 60) : 0;
    /* a new join link arrived: the old complaint about the code no longer applies */
    useEffect(() => setErr((e) => (e === "kode_papan" ? null : e)), [N.kode]);
    /* "reveal" is on from the moment a NIM is sent until Mulai Berburu: the
       answer makes the group known before this form is done, and the reveal
       must not be skipped by that. A phone that signs in by itself on connect
       (a saved NIM) never sets it and goes straight to the hunt. */
    const submit = async (e, given) => {
      if (e) e.preventDefault();
      const v = given || nim;
      if (busy || v.length < 4) return;
      setBusy(true);
      setErr(null);
      H.set({ reveal: true });
      const r = await H.masuk(v);
      if (r.ok) return;
      setBusy(false);
      H.set({ reveal: false });
      setErr(r.kode || r.alasan || "galat");
    };
    /* a NIM from the web's QR link signs in as soon as the PC answers */
    useEffect(() => {
      if (!H.urlNim || N.status !== "live" || noSession) return;
      const v = H.urlNim;
      H.urlNim = null;
      setNim(v);
      submit(null, v);
    }, [N.status, noSession]);
    if (noSession) {
      const now = new Date().toTimeString().slice(0, 5);
      const next = SLOTS.find((t) => t > now);
      return html`<${H.Shell}><${H.StateView} icon="hourglass-high" title=${L("Belum ada perburuan", "No hunt yet")}
        body=${next ? L(`Perburuan berikutnya mulai pukul ${next}. Halaman ini terbuka sendiri saat asisten memulainya.`, `The next hunt starts at ${next}. This page opens by itself when the assistant starts it.`) : L("Tidak ada sesi lagi hari ini. Halaman ini terbuka sendiri saat asisten memulai sesi.", "There are no more sessions today. This page opens by itself when an assistant starts one.")}><${AsistenLink} /></${H.StateView}></${H.Shell}>`;
    }
    const msg = why && ({
      tak_terdaftar: L("NIM ini tidak ada di daftar sesi yang berjalan. Cek lagi, atau panggil asisten.", "This NIM isn't on the running session's list. Check it, or call an assistant."),
      tak_ada_sesi: L("Belum ada sesi yang berjalan. Tunggu asisten memulainya.", "No session is running yet. Wait for the assistant to start it."),
      nim_cacat: L("NIM hanya berisi angka dan huruf, 4 sampai 20 karakter.", "A NIM has only digits and letters, 4 to 20 characters."),
      terlalu_sering: wait ? L(`Terlalu banyak percobaan dari jaringan ini. Tunggu sekitar ${wait} menit, lalu coba lagi.`, `Too many tries from this network. Wait about ${wait} minutes, then try again.`) : L("Terlalu banyak percobaan. Tunggu sebentar atau panggil asisten.", "Too many tries. Wait a moment or call an assistant."),
      kode_papan: L("Buka papan ini dari tautan di langkah Perburuan situs IRIS, bukan dari alamat yang diketik. NIM-mu masih tersimpan.", "Open this board from the link in the IRIS site's Hunt step, not from a typed address. Your NIM is still saved."),
      sedang_dipakai: L("NIM ini sedang masuk di ponsel lain. Keluar dulu di sana, atau minta asisten melepasnya.", "This NIM is signed in on another phone. Log out there first, or ask an assistant to release it."),
      sudah_masuk: L("Kamu masih masuk. Keluar dulu kalau mau pakai NIM lain.", "You're still signed in. Log out first to use another NIM."),
      dilepas: L("Asisten melepas NIM-mu. Masuk lagi dengan NIM.", "An assistant released your NIM. Sign in again."),
      tab_lain: L("Tab lain di ponsel ini masuk sebagai orang lain, jadi tab ini keluar.", "Another tab on this phone signed in as someone else, so this one logged out."),
    }[why] || H.NET(L("Tidak tersambung ke papan skor. Cek internetmu, lalu coba lagi.", "Not connected to the scoreboard. Check your internet, then try again."), L("Tidak tersambung ke papan skor. Cek Wi-Fi IRIS_IOT di ponselmu, lalu coba lagi.", "Not connected to the scoreboard. Check the IRIS_IOT Wi-Fi on your phone, then try again.")));
    return html`<${Center}>
      <h1>${L("Masuk dengan NIM", "Sign in with your NIM")}</h1>
      <p class="hn-muted">${L("Kelompokmu diambil dari daftar sesi ini.", "Your group comes from this session's list.")}</p>
      <form onSubmit=${submit}>
        <label class="fld">NIM<input class="mono" aria-label="NIM" inputmode="numeric" autocomplete="off" maxlength="20" value=${nim} aria-invalid=${msg ? "true" : undefined} onInput=${(e) => setNim((e.target.value = e.target.value.replace(/[^0-9A-Za-z]/g, "").toUpperCase()))} placeholder="1032230310" /></label>
        ${msg && html`<p class="fld__error" role="alert">${msg}</p>`}
        <${Btn} type="submit" kind="primary" disabled=${nim.length < 4 || busy}>${busy ? L("Mencari", "Looking up") : L("Masuk", "Sign in")}</${Btn}>
      </form>
      <${AsistenLink} />
    </${Center}>`;
  };
  /* just signed in: whose beacon it is and who else hunts it, once */
  const Reveal = ({ g }) => {
    const st = H.useStore();
    H.useNet();
    return html`<${Center} style=${`--g:var(--group-${g})`}>
      <p class="eyebrow">${H.kelompok(g)}</p>
      <h1 class="hn-form__g">${H.gname(g)}</h1>
      ${SYNC[g] && html`<p class="hn-muted">${L(`Beacon kalian memancar dengan sync word ${SYNC[g]}. Papan lain tidak akan terbaca.`, `Your beacon sends on sync word ${SYNC[g]}. Other boards won't be read.`)}</p>`}
      <${People} g=${g} />
      ${!st.sound && html`<div class="hn-izin"><p class="small">${L("Izinkan suara dan getar supaya kamu bisa berburu tanpa melihat layar.", "Allow sound and vibration so you can hunt without watching the screen.")}</p><${Btn} icon="speaker-high" onClick=${H.unlockSound}>${L("Izinkan", "Allow")}</${Btn}></div>`}
      <${Btn} kind="primary" icon="target" onClick=${() => { H.set({ reveal: false }); H.go("hunt"); }}>${L("Mulai Berburu", "Start Hunting")}</${Btn}>
    </${Center}>`;
  };
  H.Join = () => (H.net.grup === null ? html`<${SignIn} />` : html`<${Reveal} g=${H.net.grup} />`);

  /* ------------------------------------------------ the claim's photo, and the sweep */
  const ClaimPhoto = ({ g, onClose }) => {
    const [file, setFile] = useState(null);
    const [url, setUrl] = useState(null);
    const [busy, setBusy] = useState(false);
    const input = useRef(null);
    useEffect(() => () => url && URL.revokeObjectURL(url), [url]);
    const choose = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      setFile(f);
      setUrl(URL.createObjectURL(f));
    };
    const send = async (close, photo) => {
      setBusy(true);
      const up = photo ? await H.uploadPhoto(g, photo) : { ok: true, berkas: null };
      const r = up.ok ? await H.klaim(g, up.berkas) : null;
      setBusy(false);
      if (!up.ok) return H.toast(L(`Foto tidak terkirim. ${H.why(up.alasan)}`, `The photo didn't go through. ${H.why(up.alasan)}`), { tone: "warn" });
      if (!r.ok) return H.toast(L(`Klaim belum bisa dikirim. ${H.why(r.alasan)}`, `The claim couldn't be sent. ${H.why(r.alasan)}`), { tone: "warn" });
      close();
      H.toast(L("Klaim dikirim. Tetap di dekat beacon.", "Claim sent. Stay near the beacon."), { tone: "ok" });
    };
    return html`<${H.Dialog} title=${L("Foto beacon di tempatnya", "Photograph the beacon where it is")} desc=${L("Asisten mengecek fotonya. Kalau ditolak, kalian bisa klaim lagi.", "An assistant checks the photo. If it's turned down, you can claim again.")} onClose=${onClose}
      foot=${(close) => html`<${Btn} kind="ghost" disabled=${busy} onClick=${() => send(close, null)}>${L("Kirim tanpa foto", "Send without a photo")}</${Btn}><${Btn} kind="primary" icon="paper-plane-tilt" disabled=${!file || busy} onClick=${() => send(close, file)}>${busy ? L("Mengirim", "Sending") : L("Kirim klaim", "Send the claim")}</${Btn}>`}>
      <input ref=${input} type="file" accept="image/*" capture="environment" hidden onChange=${choose} />
      <button type="button" class="hn-photo" onClick=${() => input.current.click()}>${url ? html`<img src=${url} alt=${L("Foto beacon", "Beacon photo")} />` : html`<${Icon} n="camera" /><span>${L("Buka kamera", "Open the camera")}</span>`}</button>
      ${url && html`<${Btn} icon="arrow-clockwise" disabled=${busy} onClick=${() => input.current.click()}>${L("Foto lagi", "Take it again")}</${Btn}>`}
    </${H.Dialog}>`;
  };
  /* Your body is the antenna: face one way, stand still while the phone takes
     the median of the group's smoothed RSSI, turn 45 degrees, repeat. */
  const Sweep = ({ g, onClose }) => {
    const need = rules().sapuan_min;
    const still = rules().sapuan_detik;
    const [vals, setVals] = useState(Array(8).fill(null));
    const [k, setK] = useState(0);
    const [rec, setRec] = useState(null);
    const [busy, setBusy] = useState(false);
    const samples = useRef([]);
    const heard = useRef(null);
    H.useInterval(() => {
      const row = H.row(g);
      /* each frame once: when the line dies the last one stays, and says nothing about this facing */
      const fresh = H.net.frame !== heard.current;
      heard.current = H.net.frame;
      if (fresh && row && row.halus != null && H.heatOf(row) !== "hilang") samples.current.push(row.halus);
      if (Date.now() - rec < still * 1000) return;
      const s = samples.current.sort((a, b) => a - b);
      setRec(null);
      if (!s.length) return H.toast(L(`Tidak ada paket selama ${still} detik. Ulangi arah ini.`, `No packets for ${still} seconds. Record this facing again.`), { tone: "warn" });
      if (navigator.vibrate && H.state.vib) navigator.vibrate(30);
      setVals((v) => v.map((x, i) => (i === k ? s[Math.floor(s.length / 2)] : x)));
      setK(Math.min(7, k + 1));
    }, rec == null ? null : 100);
    const start = () => {
      samples.current = [];
      heard.current = H.net.frame;
      setRec(Date.now());
    };
    const done = vals.filter((v) => v != null).length;
    const best = done ? vals.indexOf(Math.max(...vals.filter((v) => v != null))) : -1;
    const send = async (close) => {
      setBusy(true);
      const r = await H.sapuan(vals, "manual");
      setBusy(false);
      if (!r.ok) return H.toast(L(`Sapuan belum terkirim. ${H.why(r.alasan)}`, `The sweep wasn't sent. ${H.why(r.alasan)}`), { tone: "warn" });
      close();
      H.toast(L(`Sapuan terkirim. Terkuat di arah jam ${clockText(best)}.`, `Sweep sent. Strongest at ${clockText(best)} o'clock.`), { tone: "ok" });
    };
    return html`<${H.Dialog} title=${L("Sapuan 8 arah", "8-facing sweep")} onClose=${onClose}
      foot=${(close) => html`<${Btn} kind="primary" icon="paper-plane-tilt" disabled=${done < need || busy || rec != null} onClick=${() => send(close)}>${L("Kirim sapuan", "Send the sweep")}</${Btn}>`}>
      <ol class="hn-steps"><li>${L("Pilih arah awal. Itu jam 12.", "Pick a starting facing. That's 12 o'clock.")}</li><li>${L(`Ketuk Rekam, lalu diam ${still} detik.`, `Tap Record, then stand still for ${still} seconds.`)}</li><li>${L("Putar 45 derajat searah jarum jam, ulangi sampai 8 arah.", "Turn 45 degrees clockwise and repeat for all 8.")}</li></ol>
      <${Dial} vals=${vals} best=${best} now=${k} />
      <${Btn} icon="record" disabled=${rec != null || busy} onClick=${start}>${rec != null ? L("Diam dulu", "Hold still") : L(`Rekam arah jam ${clockText(k)}`, `Record ${clockText(k)} o'clock`)}</${Btn}>
      <p class="small">${L(`${done} dari 8 arah terekam. Paling sedikit ${need} arah sebelum sapuan bisa dikirim.`, `${done} of 8 facings recorded. At least ${need} before the sweep can be sent.`)}</p>
    </${H.Dialog}>`;
  };
  /* the eight facings on a clock, each with what was heard there */
  const Dial = ({ vals, best, now }) => html`<ol class="hn-dial">${vals.map((v, i) => html`<li style=${`--i:${i}`} class=${i === best ? "is-best" : v != null ? "is-done" : ""} aria-current=${i === now ? "step" : undefined} data-tip=${v == null ? undefined : `${H.fmt(v)} dBm`}>${clockText(i)}</li>`)}</ol>`;

  /* ------------------------------------------------ Detail: the radio link */
  const statsOf = (v) => ({ min: Math.min(...v), max: Math.max(...v), mean: v.reduce((a, b) => a + b, 0) / v.length });
  const Details = ({ g, onClose }) => {
    H.useNet();
    const [which, setWhich] = useState(0);
    const [range, setRange] = useState(5);
    const row = H.row(g) || {};
    const f = H.net.frame;
    const sw = f.sapuan[g];
    const jit = H.jitter(g);
    const rows = H.packets(g);
    const trend = H.trend10(g);
    const FIGS = [
      [L("RSSI halus", "Smoothed RSSI"), H.fmt(row.halus), "dBm", "halus", 0],
      ["SNR", H.fmt(row.snr, 1), "dB", "snr", 1],
      [L("Perkiraan jarak", "Estimated distance"), H.fmt(row.jarak_m, 1), "m", "jarak", 1],
      [L("Delay satu arah", "One-way delay"), H.fmt(row.delay_ms), "ms", "delay", 0],
      ["Jitter", H.fmt(jit, 1), "ms", "delay", 1],
      [L("Paket hilang", "Lost packets"), H.fmt(row.rugi_persen, 1), "%", "lost", 1],
    ];
    const [title, , unit, key, dp] = FIGS[which];
    const data = H.series(g, key)().filter((d) => d.t >= Date.now() - range * 60000);
    const s = data.length > 1 && statsOf(data.map((d) => d.v));
    const csv = () => {
      const lines = rows.slice().reverse().map((r) => (r.lost ? `${r.seq},,,,,` : [r.seq, r.tx, r.rx, r.delay, r.rssi, r.snr].map((x) => (x == null ? "" : x)).join(",")));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([["seq,waktu_kirim_beacon,waktu_terima_pc,delay_ms,rssi,snr", ...lines].join("\n") + "\n"], { type: "text/csv" }));
      a.download = `paket-kelompok-${g}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    const model = f.model;
    const RADIO = [
      [L("Frekuensi", "Frequency"), f.radio.freq],
      ["SF / BW", `SF${f.radio.sf} · ${f.radio.bw}`],
      [L("Daya", "Power"), f.radio.daya],
      SYNC[g] && ["Sync word", SYNC[g]],
      [L("Jadwal kirim", "Send schedule"), L("TDMA 500 ms, slot 50 ms per kelompok", "TDMA 500 ms, a 50 ms slot per group")],
      [L("Model jarak", "Distance model"), L(`RSSI 1 m ${H.fmt(model.rssi_1m)} dBm, n ${H.fmt(model.n, 1)}, arena ${H.fmt(model.arena_m)} m`, `RSSI at 1 m ${H.fmt(model.rssi_1m)} dBm, n ${H.fmt(model.n, 1)}, arena ${H.fmt(model.arena_m)} m`)],
    ].filter(Boolean);
    return html`<${H.Dialog} size="side" title=${L("Detail", "Details")} desc=${H.gfull(g)} onClose=${onClose}>
      <p class="small">${trend === "naik" ? L("Mendekat dalam 10 detik terakhir.", "Getting closer over the last 10 seconds.") : trend === "turun" ? L("Menjauh dalam 10 detik terakhir.", "Moving away over the last 10 seconds.") : L("Stabil dalam 10 detik terakhir.", "Steady over the last 10 seconds.")}${" "}${L("Angka ini juga masuk jurnal Modul 4.", "These numbers also go into the Module 4 journal.")}</p>
      <div class="hn-figs" role="group" aria-label=${L("Pilih grafik", "Pick a chart")}>${FIGS.map(([l, v, u], i) => html`<button type="button" aria-pressed=${String(i === which)} onClick=${() => setWhich(i)}><span class="lbl">${l}</span><b class="mono">${v}<small>${u}</small></b></button>`)}</div>
      <${H.LineChart} data=${data} unit=${unit} dp=${dp} title=${title} />
      <div class="hn-row"><${H.Seg} value=${range} onChange=${setRange} label=${L("Rentang", "Range")} items=${[1, 5, 15].map((v) => ({ v, l: H.menit(v) }))} />
        ${s && html`<span class="small">${L(`terendah ${H.fmt(s.min, dp)} · tertinggi ${H.fmt(s.max, dp)} · rata-rata ${H.fmt(s.mean, dp)}`, `lowest ${H.fmt(s.min, dp)} · highest ${H.fmt(s.max, dp)} · average ${H.fmt(s.mean, dp)}`)}</span>`}</div>
      ${sw && html`<h3 class="h3">${H.T("Sapuan terakhir", "Latest sweep")}</h3>
        <p class="small">${L(`Terkuat di arah jam ${clockText(sw.terkuat)}, oleh ${sw.oleh || L("Anggota", "A member")} pada ${sw.at.slice(0, 5)}.`, `Strongest at ${clockText(sw.terkuat)} o'clock, by ${sw.oleh || L("Anggota", "A member")} at ${sw.at.slice(0, 5)}.`)}</p><${Dial} vals=${sw.arah} best=${sw.terkuat} />`}
      <h3 class="h3">${H.T("Pengaturan radio", "Radio settings")}</h3>
      <dl class="hn-kv">${RADIO.map(([a, b]) => html`<div><dt class="small">${a}</dt><dd class="mono">${b}</dd></div>`)}</dl>
      <div class="hn-row"><h3 class="h3">${H.T("Paket terakhir", "Latest packets")}</h3><${Btn} sm icon="download-simple" disabled=${!rows.length} onClick=${csv}>${L("Unduh CSV", "Download CSV")}</${Btn}></div>
      ${rows.length
        ? html`<table class="hn-packets"><thead><tr><th>#</th><th>${L("Kirim / terima", "Sent / received")}</th><th>Delay</th><th>RSSI · SNR</th></tr></thead>
          <tbody>${rows.map((r) => (r.lost ? html`<tr key=${r.seq}><td>${r.seq}</td><td colspan="3" class="hn-merah">${L("hilang", "lost")}</td></tr>` : html`<tr key=${r.seq}><td>${r.seq}</td><td>${r.tx || "·"}<br />${r.rx || "·"}</td><td>${r.delay == null ? "·" : r.delay + " ms"}</td><td>${r.rssi == null ? "·" : r.rssi} · ${H.fmt(r.snr, 1)}</td></tr>`))}</tbody></table>`
        : html`<p class="small">${L("PC belum menerima paket dari hunter kelompok ini.", "The PC hasn't had a packet from this group's hunter yet.")}</p>`}
    </${H.Dialog}>`;
  };

  /* ------------------------------------------------ Buru */
  H.Hunt = () => {
    const N = H.useNet();
    const member = N.grup !== null;
    const g = H.viewGroup();
    const row = H.row(g);
    const heat = H.heatOf(row);
    const [open, setOpen] = useState(null);
    const close = () => setOpen(null);
    useEffect(() => {
      if (member) H.feelHeat(heat === "menang" ? "hilang" : heat);
    });
    /* an asisten looks at any group; the choice stays while they look around */
    const pick = !member && H.groups().length > 0 && html`<div class="hn-row"><${Badge} tone="accent">${L("Melihat sebagai asisten", "Viewing as an assistant")}</${Badge}><${H.GroupChips} ids=${H.groups()} value=${g} onPick=${H.setViewGroup} label=${L("Kelompok", "Group")} /></div>`;
    if (!row) {
      /* the hunter's own report tells "online but hears nothing" apart from "not on the network" */
      const p = H.papan(g);
      const [icon, title, body] = N.frame.kunci_salah.includes(g)
        ? ["lock-key", L("Kunci papan kelompokmu salah", "Your group's board key is wrong"), L("Papan kelompokmu mengirim kunci yang salah, jadi pesannya dibuang. Tempel kunci dari langkah Perburuan situs ke HUNT_KEY di hunter.ino dan beacon.ino, lalu unggah ulang.", "Your group's board is sending the wrong key, so its messages are dropped. Paste the key from the site's Hunt step into HUNT_KEY in hunter.ino and beacon.ino, then upload again.")]
        : p && p.hunter && p.hunter.online
          ? ["broadcast", L("Hunter kelompokmu online, belum mendengar beacon", "Your hunter is online but hears no beacon yet"), L("Pastikan beacon menyala dan sudah mencetak SIAP DISEMBUNYIKAN, lalu dekati. Beacon dan hunter harus memakai folder kelompok yang sama.", "Make sure the beacon is on and has printed READY TO HIDE, then walk closer. The beacon and the hunter must both come from your group's folder.")]
          : ["broadcast", L("Menunggu hunter kelompokmu", "Waiting for your group's hunter"), H.NET(L("Nyalakan papan hunter dan pastikan tersambung ke hotspot kelompokmu: pita 2,4 GHz, keamanan WPA2, data seluler menyala (iPhone: Maksimalkan Kompatibilitas). Serial Monitor-nya menyebut sebabnya.", "Power the hunter board and make sure it's on your group's hotspot: 2.4 GHz band, WPA2 security, mobile data on (iPhone: Maximize Compatibility). Its Serial Monitor says why not."), L("Nyalakan papan hunter dan pastikan tersambung ke Wi-Fi IRIS_IOT. Serial Monitor-nya menyebut sebabnya.", "Power the hunter board and make sure it's on the IRIS_IOT Wi-Fi. Its Serial Monitor says why not."))];
      return html`<${H.Shell} tab="hunt">${pick}<${H.StateView} icon=${icon} title=${title} body=${body} /></${H.Shell}>`;
    }
    /* what a member must act on or read goes above the heat on a phone */
    const claimFirst = member && (row.status !== "memburu" || !!row.calon);
    return html`<${H.Shell} tab="hunt"><h1 class="sr">${L("Buru", "Hunt")}</h1>${pick}
      <div class="hn-buru" data-klaim=${claimFirst ? "" : undefined}>
        <${Heat} g=${g} row=${row} heat=${heat} onSweep=${member && (() => setOpen("sweep"))} onDetails=${() => setOpen("details")} />
        <div><${Claim} key=${g} g=${g} row=${row} heat=${heat} member=${member} onClaim=${() => setOpen("claim")} /><${Race} g=${g} /></div>
      </div>
      ${open === "claim" && html`<${ClaimPhoto} g=${g} onClose=${close} />`}
      ${open === "sweep" && html`<${Sweep} g=${g} onClose=${close} />`}
      ${open === "details" && html`<${Details} g=${g} onClose=${close} />`}
    </${H.Shell}>`;
  };

  /* ------------------------------------------------ Tim */
  const People = ({ g }) => html`<ul class="hn-people">${H.members(g).map((m) => html`<li style=${`--g:var(--group-${g})`}><span class="av" aria-hidden="true">${H.initials(m.nama)}</span>
    <span><b>${m.nama}</b>${m.peran && html` <span class="small">${L(...H.ROLES[m.peran].l)}</span>`}</span>
    <i data-on=${m.hadir ? "" : undefined} role="img" aria-label=${m.hadir ? L("Tersambung", "Connected") : L("Belum tersambung", "Not connected")}></i></li>`)}</ul>`;
  H.PingLog = ({ rows, empty }) => (rows.length ? html`<ul class="hn-log">${rows.map(([at, who, what]) => html`<li><span class="mono">${at}</span><span><b>${who}</b> ${what}</span></li>`)}</ul>` : html`<p class="small">${empty}</p>`);
  H.Team = () => {
    const N = H.useNet();
    const g = N.grup;
    const [rest, setRest] = useState(false);
    const gap = N.frame.model.aturan.jeda_sinyal;
    const role = N.peranTim;
    const setRole = async (v) => {
      const r = await H.timPeran(v === role ? null : v);
      if (!r.ok) H.toast(L("Peran belum tersimpan. Coba lagi.", "The role wasn't saved. Try again."), { tone: "warn" });
    };
    const signal = async (p) => {
      setRest(true);
      setTimeout(() => setRest(false), gap * 1000);
      const r = await H.ping(p.k);
      if (r.ok) H.toast(gap ? L(`Sinyal terkirim. Tunggu ${gap} detik sebelum sinyal berikutnya.`, `Signal sent. Wait ${gap} seconds before the next one.`) : L("Sinyal terkirim.", "Signal sent."), { tone: "ok" });
      else H.toast(r.kode === "terlalu_cepat" ? L(`Tunggu ${gap} detik sebelum sinyal berikutnya.`, `Wait ${gap} seconds before the next signal.`) : H.NET(L("Sinyal tidak terkirim. Cek sambungan internetmu.", "The signal didn't go through. Check your internet connection."), L("Sinyal tidak terkirim. Cek Wi-Fi IRIS_IOT di ponselmu.", "The signal didn't go through. Check the IRIS_IOT Wi-Fi on your phone.")), { tone: "warn" });
    };
    const calling = N.frame.panggil[g] != null;
    const call = async () => {
      const r = await H.panggil(calling);
      if (r.ok) H.toast(r.aktif ? L("Asisten dipanggil.", "Assistant called.") : L("Panggilan dibatalkan.", "Call cancelled."), { tone: "ok" });
      else H.toast(H.NET(L("Panggilan tidak terkirim. Cek sambungan internetmu.", "The call didn't go through. Check your internet connection."), L("Panggilan tidak terkirim. Cek Wi-Fi IRIS_IOT di ponselmu.", "The call didn't go through. Check the IRIS_IOT Wi-Fi on your phone.")), { tone: "warn" });
    };
    const ann = N.frame.pengumuman;
    const log = N.pings.filter((p) => p.grup === g).slice(-5).reverse().map((p) => [p.at.slice(0, 5), p.dari || L("Anggota", "A member"), H.pingText(p.kode).toLowerCase()]);
    if (ann) log.push([ann.at.slice(0, 5), L("Asisten", "Assistant"), ann.teks]);
    return html`<${H.Shell} tab="team"><h1 class="sr">${L("Tim", "Team")}</h1><div class="hn-dua"><div>
      <${H.Card} title=${L("Sinyal tim", "Team signals")} sub=${L(`hanya ${H.gname(g)} dan asisten`, `${H.gname(g)} and assistants only`)}>
        <div class="hn-sig">${PINGS.map((p) => html`<${Btn} icon=${p.i} disabled=${rest} onClick=${() => signal(p)}>${L(...p.l)}</${Btn}>`)}</div>
        <${H.PingLog} rows=${log} empty=${L("Belum ada sinyal.", "No signals yet.")} />
      </${H.Card}>
      <${H.Card} class="hn-help" title=${L("Butuh bantuan?", "Need help?")} action=${calling && html`<${Badge} tone="warn">${L("Memanggil", "Calling")}</${Badge}>`}>
        <p class="hn-muted">${L("Papan mati, baterai habis, atau bingung? Asisten melihat panggilanmu di Ruang Kendali.", "Board dead, battery flat, or stuck? The assistants see your call in Mission Control.")}</p>
        <${Btn} icon=${calling ? "x" : "hand-waving"} onClick=${call}>${calling ? L("Batalkan panggilan", "Cancel the call") : L("Panggil asisten", "Call an assistant")}</${Btn}>
      </${H.Card}>
      </div><div>
      <${H.Card} title=${L("Timmu", "Your team")}>
        <${People} g=${g} />
        <${H.Seg} class="hn-role" value=${role} onChange=${setRole} label=${L("Peranmu", "Your role")} items=${Object.entries(H.ROLES).map(([v, r]) => ({ v, l: L(...r.l), icon: r.i }))} />
        <p class="small">${role ? L(...H.ROLES[role].d) : L("Pilih peranmu kalau timmu membagi tugas. Layar Buru sama untuk semua.", "Pick your role if your team splits the jobs. The Hunt screen is the same for everyone.")}</p>
      </${H.Card}>
      </div></div></${H.Shell}>`;
  };
})();
