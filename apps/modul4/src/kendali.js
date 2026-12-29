/* Perburuan LoRa IRIS: Ruang Kendali, the asisten's side. Two parts: the round
   that runs (Perburuan) and every number it is played by (Aturan). */
(function () {
  const { html, useState } = window.htmPreact;
  const H = window.H;
  const { L, Icon, Btn, Badge, Card, Dialog, Confirm, MenuItem } = H;

  const act = async (aksi, extra, ok) => {
    const r = await H.asisten(aksi, extra);
    if (r.ok) H.toast(ok, { tone: "ok" });
    else H.toast(L(`Gagal. ${H.why(r.alasan)}`, `That failed. ${H.why(r.alasan)}`), { tone: "warn" });
    return r;
  };

  /* ------------------------------------------------ the token */
  const TokenGate = () => {
    const N = H.useNet();
    const [code, setCode] = useState("");
    const [err, setErr] = useState(null);
    const [busy, setBusy] = useState(false);
    const open = async (e) => {
      e.preventDefault();
      if (code.length < 4 || busy) return;
      setBusy(true);
      const r = await H.tryToken(code);
      setBusy(false);
      if (r.ok) return;
      setErr(r.alasan === "token salah" ? r.left : -1);
      setCode("");
    };
    return html`<${H.Shell}><section class="card hn-form"><h1>${H.T("Masukkan token", "Enter the token")}</h1>
      <p class="hn-muted">${L("Token 6 huruf ada di Konsol, bagian Server, saat Modul 4 berjalan.", "The 6-letter token is in the Console, Server section, while Module 4 runs.")}</p>
      <form onSubmit=${open}>
        <label class="fld"><span>${L("Token asisten", "Assistant token")}</span>
          <input class="mono hn-token" aria-label=${L("Token asisten", "Assistant token")} aria-invalid=${err != null ? "true" : undefined} autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" value=${code} onInput=${(e) => setCode((e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12)))} />
          ${err != null && html`<span class="fld__error" role="alert">${err >= 0 ? L(`Token salah. Sisa kesempatan sebelum sambungan ditutup: ${err}.`, `Wrong token. Tries left before the connection closes: ${err}.`) : L("Tidak tersambung ke PC. Coba lagi.", "Not connected to the PC. Try again.")}</span>`}</label>
        <${Btn} type="submit" kind="primary" icon="lock-key" disabled=${code.length < 4 || busy}>${L("Buka", "Open")}</${Btn}>
        <${Btn} kind="ghost" icon="arrow-left" onClick=${() => H.go("hunt")}>${N.grup === null ? L("Kembali ke Masuk NIM", "Back to the NIM Sign-In") : L("Kembali ke Perburuan", "Back to the Hunt")}</${Btn}>
      </form></section></${H.Shell}>`;
  };

  /* ------------------------------------------------ dialogs */
  const ReleaseNim = ({ onClose }) => {
    const [nim, setNim] = useState("");
    return html`<${Dialog} title=${L("Lepas NIM", "Release a NIM")} onClose=${onClose}
      foot=${(c) => html`<${Btn} onClick=${c}>${L("Batal", "Cancel")}</${Btn}><${Btn} kind="primary" disabled=${nim.length < 4} onClick=${() => { c(); act("lepas_nim", { nim }, L("NIM dilepas. Ponselnya kembali ke layar masuk.", "NIM released. That phone is back on the sign-in screen.")); }}>${L("Lepas", "Release")}</${Btn}>`}>
      <p>${L("Pakai ini kalau seseorang tidak bisa masuk karena NIM-nya masih terbuka di ponsel lain, misalnya ponselnya mati atau hilang.", "Use this when someone can't sign in because their NIM is still open on another phone, for example a dead or lost phone.")}</p>
      <label class="fld"><span>NIM</span><input class="mono" inputmode="numeric" autocomplete="off" maxlength="20" value=${nim} onInput=${(e) => setNim((e.target.value = e.target.value.replace(/[^0-9A-Za-z]/g, "").toUpperCase()))} /></label></${Dialog}>`;
  };
  /* "Ukur Ulang di 1 M": whose hunter is held 1 m from its beacon */
  const Calibrate = ({ onClose }) => {
    const ready = H.useNet().frame.grup.filter((r) => r.halus != null).map((r) => r.grup);
    const [pick, setPick] = useState(ready[0]);
    return html`<${Dialog} title=${L("Kalibrasi 1 m", "1 m calibration")} onClose=${onClose}
      foot=${(c) => html`<${Btn} onClick=${c}>${L("Batal", "Cancel")}</${Btn}><${Btn} kind="primary" disabled=${!ready.includes(pick)} onClick=${() => { c(); act("kalibrasi", { grup: pick }, L("Kalibrasi tersimpan.", "Calibration saved.")); }}>${L("Ukur", "Measure")}</${Btn}>`}>
      <p>${L("Taruh hunter 1 m dari beacon, diam 5 detik, lalu tekan Ukur. Seluruh perkiraan jarak ikut bergeser.", "Put the hunter 1 m from the beacon, still for 5 seconds, then press Measure. Every distance estimate shifts with it.")}</p>
      <div class="fld"><span>${L("Hunter kelompok", "Group's hunter")}</span>${ready.length ? html`<${H.GroupChips} ids=${ready} value=${pick} onPick=${setPick} label=${L("Hunter kelompok", "Group's hunter")} />` : html`<span class="small">${L("Belum ada hunter yang mengirim data.", "No hunter is sending data yet.")}</span>`}</div></${Dialog}>`;
  };
  const REASONS = [["Bukan beacon kelompok ini", "Not this group's beacon"], ["Foto buram", "Blurry photo"], ["Beacon dipindah", "The beacon was moved"], ["Lainnya", "Something else"]];
  const TurnDown = ({ g, waiting, onClose }) => {
    const [why, setWhy] = useState(0);
    const [other, setOther] = useState("");
    const free = why === REASONS.length - 1;
    const alasan = (free && other.trim()) || L(...REASONS[why]);
    return html`<${Dialog} title=${L(`Tolak klaim ${H.gname(g)}`, `Turn down ${H.gname(g)}'s claim`)} onClose=${onClose}
      foot=${(c) => html`<${Btn} onClick=${c}>${L("Batal", "Cancel")}</${Btn}><${Btn} kind="danger" disabled=${!waiting} onClick=${() => { c(); act("tolak", { grup: g, alasan }, L("Klaim ditolak. Kelompok melihat alasannya.", "Claim turned down. The group sees the reason.")); }}>${L("Tolak", "Turn Down")}</${Btn}>`}>
      ${waiting ? "" : html`<p role="status">${L("Klaim ini sudah diputuskan asisten lain.", "Another assistant has already decided this claim.")}</p>`}
      <div class="hn-chips" role="group" aria-label=${L("Alasan", "Reason")}>${REASONS.map((r, i) => html`<button type="button" class="chipbtn" aria-pressed=${String(i === why)} onClick=${() => setWhy(i)}>${L(...r)}</button>`)}</div>
      ${free && html`<label class="fld"><span>${L("Alasan", "Reason")}</span><input maxlength="120" value=${other} onInput=${(e) => setOther(e.target.value)} /></label>`}</${Dialog}>`;
  };
  const Start = ({ onClose }) => html`<${Dialog} title=${L("Mulai sesi", "Start a session")} onClose=${onClose} foot=${(c) => html`<${Btn} onClick=${c}>${L("Batal", "Cancel")}</${Btn}>`}>${(c) => html`
    <p>${L("Biasanya sesi mulai sendiri sesuai jam. Pilih sesi untuk memulainya sekarang.", "Sessions normally start on their own at the scheduled time. Pick one to start it now.")}</p>
    <div class="hn-sesi">${H.net.frame.sesi_mulai.map((t, i) => html`<${Btn} onClick=${() => { c(); act("sesi_mulai", { sesi: i + 1 }, L(`Sesi ${i + 1} dimulai.`, `Session ${i + 1} started.`)); }}>${L(`Sesi ${i + 1} · ${t}`, `Session ${i + 1} · ${t}`)}</${Btn}>`)}</div>`}</${Dialog}>`;
  /* what asks before it happens: title, sentence, button, action, what it says afterwards */
  const ASK = {
    kunci: () => [L("Kunci papan baru", "New board keys"), L("Semua kelompok harus mengunggah ulang hunter dan beacon dengan kunci baru dari langkah Perburuan situs. Papan yang lama dibuang sampai itu. Lakukan ini hanya kalau kunci bocor.", "Every group must upload its hunter and beacon again with the new key from the site's Hunt step. The old boards are ignored until then. Only do this if a key leaked."), L("Putar kunci", "Change the keys"), "kunci_baru", L("Kunci papan baru sudah dipakai.", "The new board keys are in use.")],
    ronde: () => [L("Mulai ronde baru", "Start a new round"), L("Semua kemajuan, klaim, foto dan jejak ronde ini dihapus. Daftar sesi dan kalibrasi tetap.", "All progress, claims, photos and the track of this round are cleared. The session list and calibration stay."), L("Ronde baru", "New round"), "reset", L("Ronde baru dimulai.", "A new round started.")],
    akhiri: () => [L("Akhiri sesi", "End the session"), L("Ponsel praktikan kembali ke layar masuk dan foto klaim dihapus.", "Student phones go back to the sign-in screen and the claim photos are deleted."), L("Akhiri sesi", "End the session"), "sesi_akhiri", L("Sesi diakhiri.", "Session ended.")],
  };
  const Ask = ({ what, onClose }) => {
    const [title, body, okLabel, aksi, done] = ASK[what]();
    return html`<${Confirm} danger title=${title} body=${body} okLabel=${okLabel} onOk=${() => act(aksi, {}, done)} onClose=${onClose} />`;
  };

  /* ------------------------------------------------ Perburuan */
  /* what keeps a Kelompok's boards from working, in one sentence, or nothing */
  const boardTip = (g) => {
    const { hunter: h, beacon: b } = H.papan(g) || {};
    const r = H.row(g);
    if ((H.net.frame.kunci_salah || []).includes(g)) return L("Papan kelompok ini memakai kunci yang salah. Unggah ulang sketch dari langkah Perburuan.", "This group's board uses the wrong key. Upload the sketch again from the Hunt step.");
    if (!h || !h.online)
      return r && r.online ? null : L("Hunter belum melapor. Periksa hotspot-nya (2,4 GHz, WPA2, data seluler) dan Serial Monitor-nya.", "The hunter isn't reporting. Check its hotspot (2.4 GHz, WPA2, mobile data) and its Serial Monitor.");
    if (!r || !r.online) return L("Hunter online, tetapi belum mendengar beacon. Periksa beacon menyala, sync word sama, dan jaraknya.", "The hunter is online but hears no beacon. Check the beacon is on, the sync words match, and the distance.");
    const clock = (k) => h.jam === k || (b && b.online && b.jam === k);
    if (clock("-")) return L("Jam sebuah papan belum ada, jadi delay tidak bisa diukur.", "A board has no clock yet, so the delay can't be measured.");
    if (clock("papan")) return L("Jam disetel papan skor karena NTP diblokir hotspot ini. Kolom delay kurang teliti.", "The clock was set by the scoreboard because this hotspot blocks NTP. The delay column is less exact.");
    if (h.wifi != null && h.wifi < -80) return L(`Sinyal Wi-Fi hunter lemah (${h.wifi} dBm). Dekatkan ponsel hotspotnya.`, `The hunter's Wi-Fi signal is weak (${h.wifi} dBm). Bring the hotspot phone closer.`);
    if (h.putus != null && h.putus >= 3) return L(`Soket hunter sudah putus ${h.putus} kali. Tautan hotspotnya tidak stabil.`, `The hunter's socket has dropped ${h.putus} times. The hotspot link is unstable.`);
    return null;
  };
  const Board = ({ name, info }) => html`<span class="mono small">${name} ${info && info.online ? (info.wifi != null ? info.wifi + " dBm" : "online") : L("belum melapor", "not reporting")}</span>`;

  const Lane = ({ g, onForce }) => {
    const f = H.net.frame;
    const r = H.row(g);
    const won = r && r.status === "menang";
    const calling = f.panggil[g] != null;
    return html`<li><span class="hn-race__n"><b>${H.gname(g)}</b><span class="small">${H.kelompok(g)}</span></span>
      <${H.Bar} p=${won ? 100 : H.closedOf(r)} label=${L("Jarak tertutup", "Distance closed")} />
      <span class="mono">${won ? H.ms(r.durasi) : H.closedOf(r) + "%"}</span>
      <span class="hn-lane__s"><${H.HeatBadge} k=${H.heatOf(r)} />${r && r.status === "menunggu" && html`<${Badge} tone="accent">${L("Klaim", "Claim")}</${Badge}>`}${calling && html`<${Badge} tone="warn">${L("Memanggil", "Calling")}</${Badge}>`}</span>
      <${H.Menu} sm icon="dots-three" label=${L(`Menu ${H.gname(g)}`, `${H.gname(g)} menu`)}>${(close) => html`
        <${MenuItem} icon="target" onClick=${() => { close(); H.setViewGroup(g); H.go("hunt"); }}>${L("Lihat di layar Buru", "View on the Hunt screen")}</${MenuItem}>
        ${calling && html`<${MenuItem} icon="check-circle" onClick=${() => { close(); act("panggil_selesai", { grup: g }, L("Panggilan ditutup.", "Call closed.")); }}>${L("Tutup panggilan", "Close the call")}</${MenuItem}>`}
        ${r && !won && html`<${MenuItem} danger icon="seal-check" onClick=${() => { close(); onForce(g); }}>${L("Paksa konfirmasi", "Force confirm")}</${MenuItem}>`}`}</${H.Menu}></li>`;
  };
  const Queue = () => {
    const rows = H.net.frame.antrian;
    const [photo, setPhoto] = useState(null);
    const [no, setNo] = useState(null);
    return html`<${Card} class="hn-queue" title=${L("Antrean klaim", "Claim queue")} action=${rows.length > 0 && html`<${Badge} tone="accent">${rows.length}</${Badge}>`}>
      ${rows.length > 0 && html`<ul>${rows.map((q) => html`<li key=${q.grup}>
        ${q.foto_url ? html`<button type="button" class="hn-thumb" aria-label=${L(`Perbesar foto klaim ${H.gname(q.grup)}`, `Enlarge ${H.gname(q.grup)}'s claim photo`)} onClick=${() => setPhoto(q)}><img src=${H.berkode(q.foto_url)} alt="" /></button>` : html`<span class="hn-thumb"><${Icon} n="camera" /><span class="small">${L("Tanpa foto", "No photo")}</span></span>`}
        <div><b>${H.gfull(q.grup)}</b><p class="small">${L(`${q.jarak_m == null ? "·" : H.fmt(q.jarak_m, 1)} m saat klaim · ${q.sejak} detik lalu · klaim ke-${q.klaim_ke}`, `${q.jarak_m == null ? "·" : H.fmt(q.jarak_m, 1)} m at the claim · ${q.sejak} seconds ago · claim ${q.klaim_ke}`)}</p>
          <div class="acts"><${Btn} onClick=${() => setNo(q.grup)}>${L("Tolak", "Turn Down")}</${Btn}><${Btn} kind="primary" onClick=${() => act("konfirmasi", { grup: q.grup }, L(`${H.gname(q.grup)} menang.`, `${H.gname(q.grup)} wins.`))}>${L("Konfirmasi", "Confirm")}</${Btn}></div></div></li>`)}</ul>`}
      <p class="small">${rows.length ? "" : L("Belum ada klaim yang menunggu.", "No claims waiting.") + " "}${L("Paksa Konfirmasi ada di menu kelompok, untuk beacon yang terbukti ketemu tapi sinyalnya jatuh.", "Force Confirm is in the group menu, for a beacon that was clearly found but whose signal dropped.")}</p>
      ${photo && html`<${H.PhotoDialog} g=${photo.grup} url=${H.berkode(photo.foto_url)} onClose=${() => setPhoto(null)} />`}
      ${no != null && html`<${TurnDown} g=${no} waiting=${rows.some((q) => q.grup === no)} onClose=${() => setNo(null)} />`}
    </${Card}>`;
  };
  const Say = () => {
    const now = H.net.frame.pengumuman;
    const [text, setText] = useState("");
    const send = async (e) => {
      e.preventDefault();
      if (text.trim() && (await act("pengumuman", { teks: text.trim() }, L("Pengumuman terkirim.", "Announcement sent."))).ok) setText("");
    };
    return html`<${Card} class="hn-say" title=${L("Pengumuman", "Announcement")} sub=${L("ke semua ponsel dan proyektor", "to every phone and the projector")}>
      <form onSubmit=${send}><label class="fld"><span>${L("Pengumuman baru", "New announcement")}</span><input maxlength="140" value=${text} onInput=${(e) => setText(e.target.value)} placeholder=${L("Contoh: 10 menit lagi, kumpul di lobi", "Example: 10 minutes left, meet at the lobby")} /></label>
      <div class="acts"><${Btn} type="submit" kind="primary" disabled=${!text.trim()}>${L("Kirim", "Send")}</${Btn}>
        ${now && html`<${Btn} onClick=${() => act("pengumuman", { teks: "" }, L("Pengumuman dihapus.", "Announcement cleared."))}>${L("Hapus pengumuman", "Clear it")}</${Btn}>`}
        <${Btn} icon="timer" onClick=${() => act("aba_aba", {}, L("Hitung mundur tampil di proyektor.", "The countdown is on the projector."))}>${L("Hitung mundur 10 detik", "10-second countdown")}</${Btn}></div></form></${Card}>`;
  };
  const Round = () => {
    const N = H.useNet();
    const [force, setForce] = useState(null);
    const ids = H.groups();
    const rows = N.frame.grup;
    const pings = N.pings.slice(-6).reverse().map((p) => [p.at.slice(0, 5), `${H.gname(p.grup)} · ${p.dari || L("Anggota", "A member")}:`, H.pingText(p.kode).toLowerCase()]);
    return html`<div class="hn-kd" data-klaim=${N.frame.antrian.length ? "" : undefined}><div>
      <${Card} title=${L("Jalur kelompok", "Group lanes")} sub=${L("dibandingkan lewat jarak tertutup", "compared by distance closed")}>
        ${ids.length ? html`<ul class="hn-lane">${ids.map((g) => html`<${Lane} key=${g} g=${g} onForce=${setForce} />`)}</ul>` : html`<p class="small">${L("Belum ada kelompok. Daftar sesi datang dari situs web lewat agent PC.", "No groups yet. The session list comes from the website through the PC agent.")}</p>`}</${Card}>
      ${ids.length > 0 && html`<${Card} title=${L("Papan kelompok", "Group boards")} sub=${L(`${H.fmt(rows.reduce((a, r) => a + (r.diterima || 0), 0))} paket diterima`, `${H.fmt(rows.reduce((a, r) => a + (r.diterima || 0), 0))} packets received`)}>
        <ul class="hn-boards">${ids.map((g) => {
          const p = H.papan(g) || {};
          const tip = boardTip(g);
          return html`<li key=${g}><b>${H.gname(g)}</b><${Board} name="hunter" info=${p.hunter} /><${Board} name="beacon" info=${p.beacon} />${tip && html`<p class="small">${tip}</p>`}</li>`;
        })}</ul></${Card}>`}
      </div><div>
      <${Queue} />
      <${Say} />
      <${Card} title=${L("Sinyal tim", "Team signals")}><${H.PingLog} rows=${pings} empty=${L("Belum ada sinyal tim.", "No team signals yet.")} /></${Card}>
      </div>
      ${force != null && html`<${Confirm} danger title=${L("Paksa konfirmasi", "Force confirm")} body=${L(`${H.gname(force)} dicatat menemukan beaconnya sekarang, tanpa klaim. Tidak bisa dibatalkan.`, `${H.gname(force)} is recorded as finding its beacon now, without a claim. This can't be undone.`)} okLabel=${L("Paksa konfirmasi", "Force confirm")} onOk=${() => act("konfirmasi", { grup: force, paksa: true }, L(`${H.gname(force)} menang.`, `${H.gname(force)} wins.`))} onClose=${() => setForce(null)} />`}
    </div>`;
  };

  /* ------------------------------------------------ Aturan */
  const metre = (v) => v + " m";
  const seconds = (dp) => (v) => L(`${H.fmt(v, dp)} detik`, `${H.fmt(v, dp)} seconds`);
  const RULES = [
    [["Jarak dan arena", "Distance and arena"], [
      { k: "arena_m", l: ["Jari-jari arena", "Arena radius"], d: ["Ruang terbuka di sekitar gedung: 300 m.", "Open ground around the building: 300 m."], u: metre },
      { k: "tangga", l: ["Tangga panas", "Heat ladder"] },
      { k: "n", l: ["Eksponen n", "Exponent n"], d: ["Makin besar, makin cepat sinyal dianggap melemah: 2 di ruang terbuka, 3 di antara tembok.", "The higher, the faster the signal is taken to fade: 2 in the open, 3 between walls."], u: (v) => H.fmt(v, 1) },
      { k: "rssi_1m", l: ["RSSI pada 1 m", "RSSI at 1 m"] },
    ]],
    [["Klaim dan sapuan", "Claim and sweep"], [
      { k: "tahan", l: ["Lama menahan tombol klaim", "How long the claim is held"], u: seconds(1) },
      { k: "sapuan_detik", l: ["Lama merekam satu arah", "Recording time per facing"], u: seconds() },
      { k: "sapuan_min", l: ["Arah paling sedikit per sapuan", "Fewest facings per sweep"], u: (v) => L(`${v} arah`, `${v} facings`) },
    ]],
    [["Sesi, sinyal dan penghargaan", "Session, signals and awards"], [
      { k: "durasi_menit", l: ["Lama sesi", "Session length"], d: ["Sesi tetap berakhir paling lambat 30 menit sebelum sesi berikutnya dijadwalkan mulai.", "A session still ends at the latest 30 minutes before the next one is scheduled."], u: H.menit },
      { k: "hening", l: ["Hilang setelah tanpa paket", "Lost after no packets for"], u: seconds() },
      { k: "jeda_sinyal", l: ["Jeda antar sinyal tim", "Pause between team signals"], u: seconds() },
      { k: "paket_min", l: ["Paket untuk ikut penghargaan", "Packets needed for the awards"], u: (v) => H.fmt(v) },
    ]],
  ];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /* what this asisten changed and has not saved; it outlives the screen */
  let draft = {};
  /* a value that equals the saved one is no change: kept, it would undo a colleague's next one */
  const changes = (m) => {
    draft = Object.fromEntries(Object.entries(draft).filter(([k, v]) => !same(v, m.aturan[k])));
    return Object.keys(draft);
  };
  const climbs = (v, [low, high]) => v.every((x, i) => x >= low && x <= high && (i === 0 || x > v[i - 1]));

  const Rules = () => {
    const m = H.useNet().frame.model;
    const [, redraw] = useState(0);
    const [busy, setBusy] = useState(false);
    const [measure, setMeasure] = useState(false);
    const put = (d) => {
      draft = d;
      redraw((n) => n + 1);
    };
    const set = (k, v) => put({ ...draft, [k]: v });
    const now = (k) => (k in draft ? draft[k] : m.aturan[k]);
    const todo = changes(m);
    const own = now("tangga");
    const ladderOk = !own || climbs(own, m.batas.tangga);
    const save = async () => {
      setBusy(true);
      const isi = Object.fromEntries(todo.map((k) => [k, draft[k]]));
      const r = await act("aturan", { isi }, L("Aturan tersimpan.", "Rules saved."));
      setBusy(false);
      /* what was typed while it was on its way stays */
      if (r.ok) put(Object.fromEntries(Object.entries(draft).filter(([k, v]) => !(k in isi) || !same(v, isi[k]))));
    };
    const Row = ({ r, children, was }) => html`<div class="hn-rule" data-rule=${r.k} data-draft=${todo.includes(r.k) ? "" : undefined}><div><b>${L(...r.l)}</b>${r.d && html`<p class="small">${L(...r.d)}</p>`}${was && html`<p class="small">${was}</p>`}</div>${children}</div>`;
    const steps = m.tangga.map((v, i) => `${H.heatLabel(H.LADDER[i].k)} ${H.fmt(v, v % 1 ? 1 : 0)} m`).join(", ");
    const row = (r) => {
      if (r.k === "rssi_1m")
        return Row({ r, was: m.diukur ? L(`diukur ${m.diukur.slice(0, 16)}`, `measured ${m.diukur.slice(0, 16)}`) : L("belum diukur, ini angka bawaan", "not measured yet, this is the default"), children: html`<div class="acts"><b class="mono">${H.fmt(m.rssi_1m, 1)} dBm</b>
          <${Btn} sm onClick=${() => setMeasure(true)}>${L("Ukur ulang di 1 m", "Measure again at 1 m")}</${Btn}>${m.diukur && html`<${Btn} sm kind="ghost" onClick=${() => act("aturan", { isi: { rssi_1m: null } }, L("Kalibrasi dilupakan.", "Calibration forgotten."))}>${L("Lupakan", "Forget it")}</${Btn}>`}</div>` });
      if (r.k === "tangga")
        return Row({ r, was: todo.includes("tangga") && L(`sekarang ${steps}`, `now ${steps}`), children: html`<${H.Switch} on=${!!own} onChange=${(on) => set("tangga", on ? m.tangga.slice() : null)}>${L("Atur sendiri", "Set by hand")}</${H.Switch}>
          ${own ? html`<div class="hn-rule__l">${own.map((v, i) => html`<label class="fld"><span>${H.heatLabel(H.LADDER[i].k)}</span><input class="mono" type="number" inputmode="numeric" aria-label=${H.heatLabel(H.LADDER[i].k)} aria-invalid=${ladderOk ? undefined : "true"} min=${m.batas.tangga[0]} max=${m.batas.tangga[1]} value=${v} onInput=${(e) => set("tangga", own.map((x, j) => (j === i ? Math.round(+e.target.value) : x)))} /></label>`)}
            ${ladderOk ? html`<p class="small">${L("Batas atas tiap tingkat, dalam meter.", "The outer edge of each step, in metres.")}</p>` : html`<p class="fld__error" role="alert">${L(`Tiap tingkat harus lebih besar dari sebelumnya, antara ${m.batas.tangga[0]} dan ${m.batas.tangga[1]} m.`, `Each step must be larger than the one before, between ${m.batas.tangga[0]} and ${m.batas.tangga[1]} m.`)}</p>`}</div>`
          : html`<p class="small hn-rule__l">${L(`Mengikuti jari-jari arena: ${steps}.`, `Follows the arena radius: ${steps}.`)}</p>`}` });
      const [min, max, step] = m.batas[r.k];
      const v = now(r.k);
      return Row({ r, was: !same(v, m.aturan[r.k]) ? L(`sekarang ${r.u(m.aturan[r.k])}`, `now ${r.u(m.aturan[r.k])}`) : !same(v, m.bawaan[r.k]) ? L(`bawaan ${r.u(m.bawaan[r.k])}`, `default ${r.u(m.bawaan[r.k])}`) : "",
        children: html`<${H.Stepper} value=${v} min=${min} max=${max} step=${step} fmt=${r.u} label=${L(...r.l)} onChange=${(x) => set(r.k, x)} />` });
    };
    const atDefault = Object.keys(m.bawaan).every((k) => same(now(k), m.bawaan[k]));
    const [one, two, three] = RULES.map(([title, rows]) => html`<${Card} title=${L(...title)}><div class="hn-rules">${rows.map(row)}</div></${Card}>`);
    return html`<div class="hn-row"><p class="hn-muted">${L("Berlaku di semua ponsel begitu disimpan, dan tetap dipakai di sesi berikutnya.", "They apply on every phone once saved, and stay for the next sessions.")}</p><${Btn} disabled=${atDefault} onClick=${() => put({ ...m.bawaan })}>${L("Kembalikan bawaan", "Back to the defaults")}</${Btn}></div>
      <div class="hn-dua"><div>${one}</div><div>${two}${three}</div></div>
      ${todo.length > 0 && html`<div class="savebar" role="region" aria-label=${L("Perubahan", "Changes")}><span>${L(`${todo.length} aturan diubah, belum disimpan`, `${todo.length} rules changed, not saved yet`)}</span><div class="acts"><${Btn} kind="ghost" onClick=${() => put({})}>${L("Urungkan", "Undo")}</${Btn}><${Btn} kind="primary" disabled=${busy || !ladderOk} onClick=${save}>${L("Simpan", "Save")}</${Btn}></div></div>`}
      ${measure && html`<${Calibrate} onClose=${() => setMeasure(false)} />`}`;
  };

  /* ------------------------------------------------ the page */
  const PARTS = [["ronde", ["Perburuan", "Hunt"], "target"], ["aturan", ["Aturan", "Rules"], "gear-six"]];
  let part = "ronde";
  const Mission = () => {
    const N = H.useNet();
    const f = N.frame;
    H.useTick(1000);
    const [, redraw] = useState(0);
    const [ask, setAsk] = useState(null);
    const done = () => setAsk(null);
    const show = (p) => {
      part = p;
      redraw((n) => n + 1);
    };
    const ids = H.groups();
    const people = ids.flatMap(H.members);
    const found = f.grup.filter((r) => r.status === "menang").length;
    const d = new Date();
    const copyLink = async () => {
      const url = location.origin + "/#k=" + N.kode;
      try {
        await navigator.clipboard.writeText(url);
        H.toast(L("Tautan disalin.", "Link copied."), { tone: "ok" });
      } catch (e) {
        H.toast(L(`Tidak bisa menyalin di sini. Tautannya: ${url}`, `Couldn't copy here. The link is: ${url}`), { tone: "warn", ms: 12000 });
      }
    };
    const arrows = (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      show(part === "ronde" ? "aturan" : "ronde");
      (e.target.nextElementSibling || e.target.previousElementSibling).focus();
    };
    const unsaved = changes(f.model).length;
    return html`<${H.Shell} tab="mission">
      ${N.usang && html`<div class="gbanner gbanner--warn" role="status"><${Icon} n="warning" /><p>${L("Halaman di PC ini dibuat dari sumber yang lebih lama daripada server-nya. Bangun ulang dengan python build.py, lalu muat ulang.", "The page on this PC was built from older sources than its server. Build it again with python build.py, then reload.")}</p></div>`}
      <div class="hn-kd__h"><div class="hn-head"><h1>${f.sesi ? H.T("Perburuan berjalan", "Hunt running") : H.T("Belum ada sesi", "No session running")}</h1><p class="eyebrow">${H.tgl(d)}${f.sesi ? L(` · Sesi ${f.sesi}`, ` · Session ${f.sesi}`) : ""}</p></div>
        ${f.sesi && html`<dl class="figs"><${H.Fig} label=${L("Jam", "Time")} value=${H.hms(d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds())} /><${H.Fig} label=${L("Sisa", "Left")} value=${H.hms(f.sesi_sisa)} />
          <${H.Fig} label=${L("Sudah ketemu", "Found")} value=${L(`${found} dari ${ids.length}`, `${found} of ${ids.length}`)} /><${H.Fig} label=${L("Praktikan tersambung", "Students connected")} value=${L(`${people.filter((m) => m.hadir).length} dari ${people.length}`, `${people.filter((m) => m.hadir).length} of ${people.length}`)} /></dl>`}
        <div class="acts">${!f.sesi && html`<${Btn} kind="primary" onClick=${() => setAsk("mulai")}>${L("Mulai sesi", "Start a session")}</${Btn}>`}
        <${H.Menu} text=${L("Lainnya", "More")}>${(close) => {
          const go = (what) => () => { close(); setAsk(what); };
          return html`<${MenuItem} icon="projector-screen" href="?stage=1" target="_blank" rel="noopener">${L("Buka proyektor", "Open the projector")}</${MenuItem}>
            ${N.kode && html`<${MenuItem} icon="link" note=${html`<span class="mono">${N.kode}</span>`} onClick=${() => { close(); copyLink(); }}>${L("Salin tautan masuk", "Copy the join link")}</${MenuItem}>`}
            <${MenuItem} icon="download-simple" href=${H.berkode("jejak.csv")} download>${L("Unduh jejak CSV", "Download the track CSV")}</${MenuItem}>
            <${MenuItem} icon="sign-out" onClick=${go("lepas")}>${L("Lepas NIM", "Release a NIM")}</${MenuItem}>
            <${MenuItem} icon="arrow-counter-clockwise" onClick=${go("ronde")}>${L("Ronde baru", "New round")}</${MenuItem}>
            <${MenuItem} icon="key" note=${L(`putaran ${f.kunci_epoch || 0}`, `round ${f.kunci_epoch || 0}`)} onClick=${go("kunci")}>${L("Kunci papan baru", "New board keys")}</${MenuItem}>
            ${f.sesi && html`<${MenuItem} danger icon="stop" onClick=${go("akhiri")}>${L("Akhiri sesi", "End the session")}</${MenuItem}>`}
            <${MenuItem} icon="lock-key" onClick=${() => { close(); H.dropToken(); }}>${L("Kunci Ruang Kendali", "Lock Mission Control")}</${MenuItem}>`;
        }}</${H.Menu}></div></div>
      <div class="tabs" role="tablist" aria-label=${L("Ruang Kendali", "Mission Control")} onKeyDown=${arrows}>${PARTS.map(([k, l, i]) => html`<button type="button" role="tab" aria-selected=${String(part === k)} tabindex=${part === k ? 0 : -1} onClick=${() => show(k)}><${Icon} n=${i} />${L(...l)}${k === "aturan" && unsaved > 0 && html`<span class="n">${unsaved}</span>`}</button>`)}</div>
      ${part === "aturan" ? html`<${Rules} />` : html`<${Round} />`}
      ${ask === "mulai" ? html`<${Start} onClose=${done} />` : ask === "lepas" ? html`<${ReleaseNim} onClose=${done} />` : ask && html`<${Ask} what=${ask} onClose=${done} />`}
    </${H.Shell}>`;
  };
  H.Mission = () => (H.useNet().role === "asisten" ? html`<${Mission} />` : html`<${TokenGate} />`);
})();
