/* Perburuan LoRa IRIS: the room's screen (?stage=1). The race fills it, the
   leader on top; a find or an overtaking takes the place of the figures for a
   moment, an asisten's countdown and the podium take the whole screen. */
(function () {
  const { html, useEffect, useState } = window.htmPreact;
  const H = window.H;
  const { L, Icon } = H;
  const MOMENT_MS = 4500;
  const FLASH_MS = 3000;

  const Moment = ({ ev }) => html`<p class="hn-stage__moment" role="status" data-k=${ev.kind} style=${`--g:var(--group-${ev.grup})`}><${Icon} n=${ev.kind === "salip" ? "arrows-left-right" : "flag-checkered"} />
    <b>${ev.kind === "salip" ? L(`${H.gname(ev.grup)} menyalip ${H.gname(ev.lawan)}!`, `${H.gname(ev.grup)} overtakes ${H.gname(ev.lawan)}!`) : L(`${H.gname(ev.grup)} menemukan beaconnya!`, `${H.gname(ev.grup)} found its beacon!`)}</b>
    ${ev.kind === "ditemukan" && ev.durasi != null && html`<span class="mono">${H.ms(ev.durasi)}</span>`}</p>`;

  H.Stage = () => {
    const N = H.useNet();
    const [count, setCount] = useState(null);
    const [flash, setFlash] = useState({});
    const [moment, setMoment] = useState(null);
    useEffect(
      () =>
        H.onEvents((evs) => {
          for (const ev of evs) {
            if (ev.kind === "aba-aba") setCount(10);
            if ((ev.kind !== "salip" && ev.kind !== "ditemukan") || ev.grup == null) continue;
            const stamp = {};
            setMoment(ev);
            setFlash((m) => ({ ...m, [ev.grup]: stamp }));
            /* a newer moment of the same Kelompok keeps its own time */
            setTimeout(() => setFlash((m) => (m[ev.grup] === stamp ? { ...m, [ev.grup]: undefined } : m)), FLASH_MS);
          }
        }),
      [],
    );
    useEffect(() => {
      if (!moment) return undefined;
      const t = setTimeout(() => setMoment(null), MOMENT_MS);
      return () => clearTimeout(t);
    }, [moment]);
    H.useInterval(() => setCount((c) => (c > 0 ? c - 1 : null)), count == null ? null : 1000);
    H.useTick(1000);
    const f = N.frame;
    const d = new Date();
    const rows = H.standings(f ? f.grup : []);
    const total = H.groups().length;
    const first = rows[0];
    const over = f && f.penghargaan.beku && f.penghargaan.podium.length > 0 && !moment;
    const title = html`<h1 class="sr">${H.T("Perburuan LoRa", "LoRa Hunt")}</h1>`;
    let body;
    if (count != null) body = html`${title}<div class="hn-stage__count"><span>${count > 0 && L("Perburuan dimulai dalam", "The hunt starts in")}</span><b class="mono">${count || L("Mulai!", "Go!")}</b></div>`;
    else if (over) body = html`<div class="hn-stage__end"><h1>${L("Selamat!", "Well done!")}</h1><${H.Podium} podium=${f.penghargaan.podium} /></div>`;
    else
      body = html`${title}<div class="hn-stage__top">${moment
        ? html`<${Moment} ev=${moment} />`
        : html`<dl class="figs"><${H.Fig} label=${L("Sisa waktu", "Time left")} value=${f && f.sesi_sisa != null ? H.hms(f.sesi_sisa) : "·"} />
          <${H.Fig} label=${L("Sudah ketemu", "Found")} value=${L(`${rows.filter((r) => r.status === "menang").length} dari ${total}`, `${rows.filter((r) => r.status === "menang").length} of ${total}`)} />
          <${H.Fig} label=${L("Memimpin", "Leading")} value=${first && (first.status === "menang" || H.closedOf(first) > 0) ? H.gname(first.grup) : "·"} /></dl>`}</div>
        ${rows.length ? html`<section class="hn-race"><ol style=${`--n:${rows.length}`}>${rows.map((r, i) => html`<${H.RaceRow} key=${r.grup} r=${r} place=${i + 1} data-flash=${flash[r.grup] ? "" : undefined} />`)}</ol></section>`
          : html`<p class="hn-muted">${f && f.sesi ? L("Belum ada hunter yang mengirim data.", "No hunter is sending data yet.") : L("Belum ada sesi yang berjalan.", "No session is running.")}</p>`}`;
    return html`<div class="hn hn-stage"><header class="hn-top"><div class="hn-top__id"><img src=${H.LOGO} alt="IRIS" /><span><b>${H.T("Perburuan LoRa", "LoRa Hunt")}</b><span class="small">${H.modul(4)}</span></span></div>
        ${N.status !== "live" && N.status !== "connecting" && html`<span class="hn-net" role="status" data-off=""><i></i><span>${L("Menyambung ulang", "Reconnecting")}</span></span>`}
        <span class="hn-stage__clock"><span class="small">${H.tgl(d)}</span><b class="mono">${H.hms(d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds())}</b></span></header>
      ${f && f.pengumuman && html`<p class="hn-ann" role="status"><${Icon} n="megaphone" /><span>${f.pengumuman.teks}</span></p>`}
      <main class="hn-main">${body}</main></div>`;
  };
})();
