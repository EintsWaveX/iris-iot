/* Perburuan LoRa IRIS, part 2: Hasil, and the screens that take over when the
   phone cannot play: no connection, a restart, a new session, the round's end. */
(function () {
  const { html, useState } = window.htmPreact;
  const H = window.H;
  const { L, Icon, Btn, Badge } = H;

  /* one line per event, for toasts, the ticker and the moments list */
  H.eventText = (ev) => {
    const g = ev.grup != null ? H.gname(ev.grup) : "";
    switch (ev.kind) {
      case "bergabung": return L(`${g} mulai mengirim data`, `${g} started sending data`);
      case "zona": return L(`${g} masuk zona ${H.heatLabel(ev.heat)}`, `${g} reached ${H.heatLabel(ev.heat)}`);
      case "klaim": return L(`${g} mengirim klaim`, `${g} sent a claim`);
      case "tolak": return L(`Klaim ${g} ditolak`, `${g}'s claim was turned down`);
      case "ditemukan": return L(`${g} menemukan beaconnya · ${H.ms(ev.durasi)}`, `${g} found its beacon · ${H.ms(ev.durasi)}`);
      case "salip": return L(`${g} menyalip ${H.gname(ev.lawan)}`, `${g} overtook ${H.gname(ev.lawan)}`);
      case "panggil": return L(`${g} memanggil asisten`, `${g} called an assistant`);
      case "sapuan": return L(`${g} menyapu 8 arah`, `${g} swept 8 facings`);
      case "kembali": return L(`Sinyal ${g} kembali`, `${g}'s signal is back`);
      case "pengumuman": return L("Pengumuman dari asisten", "An announcement from the assistants");
      case "kalibrasi": return L(`Kalibrasi 1 m dari ${g}`, `1 m calibration from ${g}`);
      case "reset": return L("Ronde baru dimulai", "A new round started");
      case "mulai": return L("Perburuan dimulai", "The hunt started");
      case "arena": return L(`Arena diubah ke ${ev.arena_m} m`, `Arena set to ${ev.arena_m} m`);
      default: return null;
    }
  };

  /* ------------------------------------------------ Hasil */
  H.PhotoDialog = ({ g, url, onClose }) => html`<${H.Dialog} size="wide" title=${L(`Foto klaim ${H.gname(g)}`, `${H.gname(g)}'s claim photo`)} onClose=${onClose}><img class="hn-foto" src=${url} alt=${L(`Foto klaim ${H.gname(g)}`, `${H.gname(g)}'s claim photo`)} /></${H.Dialog}>`;
  H.Podium = ({ podium }) => {
    const [photo, setPhoto] = useState(null);
    return html`<ol class="hn-pod">${[0, 1, 2].map((i) => {
      const p = podium[i];
      if (!p) return html`<li class="is-open"><b class="mono">${i + 1}</b><span class="small">${L("Belum ada", "Nobody yet")}</span></li>`;
      return html`<li key=${p.grup}><b class="mono">${p.posisi}</b><span><b>${H.gname(p.grup)}</b><span class="small">${H.kelompok(p.grup)}</span></span>
        ${p.foto_url && H.net.kode && html`<button type="button" class="hn-thumb" aria-label=${L(`Perbesar foto klaim ${H.gname(p.grup)}`, `Enlarge ${H.gname(p.grup)}'s claim photo`)} onClick=${() => setPhoto(p)}><img src=${H.berkode(p.foto_url)} alt="" /></button>`}
        <span class="mono">${H.ms(p.durasi)}</span></li>`;
    })}</ol>${photo && html`<${H.PhotoDialog} g=${photo.grup} url=${H.berkode(photo.foto_url)} onClose=${() => setPhoto(null)} />`}`;
  };
  const AWARDS = [
    { k: "pendekat_tercepat", i: "lightning", l: ["Pendekat Tercepat", "Fastest Closer"], v: (n) => L(`${H.fmt(n, 1)} dB per detik`, `${H.fmt(n, 1)} dB per second`) },
    { k: "tautan_tercepat", i: "timer", l: ["Tautan Tercepat", "Fastest Link"], v: (n) => L(`delay terbaik ${H.fmt(n)} ms`, `best delay ${H.fmt(n)} ms`) },
    { k: "tautan_terandal", i: "shield-check", l: ["Tautan Terandal", "Most Reliable Link"], v: (n) => L(`${H.fmt(n, 1)}% hilang`, `${H.fmt(n, 1)}% lost`) },
  ];
  H.Results = () => {
    const f = H.useNet().frame;
    const aw = f.penghargaan;
    const need = H.fmt(f.model.aturan.paket_min);
    const moments = f.peristiwa.filter((e) => e.kind === "salip" || e.kind === "ditemukan").slice(-8).reverse();
    return html`<${H.Shell} tab="results">
      <div class="hn-head"><h1>${H.T("Hasil perburuan", "Hunt results")}</h1><p class="eyebrow">${H.tgl(new Date())}${f.sesi ? L(` · Sesi ${f.sesi}`, ` · Session ${f.sesi}`) : ""}</p></div>
      <div class="hn-dua"><div>
        <${H.Card} title=${L("Podium", "Podium")}>
          <${H.Podium} podium=${aw.podium} />
          ${!aw.podium.length && html`<p class="small">${L("Podium terisi begitu asisten mengonfirmasi beacon pertama.", "The podium fills once an assistant confirms the first beacon.")}</p>`}
        </${H.Card}>
        <${H.Card} title=${L("Momen penting", "Key moments")}>
          ${moments.length ? html`<ul class="hn-log hn-moments">${moments.map((e) => html`<li><span class="mono">${H.ms(e.t)}</span><span>${H.eventText(e)}</span></li>`)}</ul>` : html`<p class="small">${L("Momen muncul saat ada yang menyalip atau menemukan beaconnya.", "Moments show up when someone overtakes or finds its beacon.")}</p>`}
        </${H.Card}>
      </div><div>
        <${H.Card} title=${L("Penghargaan", "Awards")} sub=${aw.beku ? undefined : L("bisa berpindah sampai ronde selesai", "can change hands until the round ends")}>
          <ul class="hn-awards">${AWARDS.map((a) => {
            const v = aw[a.k];
            return html`<li><${Icon} n=${a.i} /><span><b>${L(...a.l)}</b><span class="small">${v ? a.v(v.nilai) : L(`butuh ${need} paket`, `needs ${need} packets`)}</span></span>${v ? html`<b>${H.gname(v.grup)}</b>` : html`<${Badge}>${L("Belum ada", "Nobody yet")}</${Badge}>`}</li>`;
          })}</ul>
        </${H.Card}>
        <${H.Card} title=${L("Jejak perburuan", "The hunt's track")}>
          <p class="hn-muted">${L("Jarak dan sinyal tiap kelompok, detik demi detik. Jejak CSV tidak memuat NIM.", "Each group's distance and signal, second by second. The track CSV holds no NIM.")}</p>
          ${H.net.kode && html`<a class="btn" href=${H.berkode("jejak.csv")} download><${Icon} n="download-simple" />${H.title(L("Unduh jejak CSV", "Download the track CSV"))}</a>`}
        </${H.Card}>
      </div></div>
    </${H.Shell}>`;
  };

  /* ------------------------------------------------ when the phone cannot play */
  H.States = ({ kind }) => {
    const retry = html`<${Btn} icon="arrow-clockwise" onClick=${H.retryNow}>${L("Coba lagi", "Try again")}</${Btn}>`;
    const [icon, title, body, action] = {
      connecting: () => ["broadcast", L("Menyambung ke PC", "Connecting to the PC"), H.NET(L("Pastikan ponselmu punya internet, lewat data seluler atau Wi-Fi.", "Make sure your phone has internet, over mobile data or Wi-Fi."), L("Pastikan ponselmu tersambung ke Wi-Fi IRIS_IOT.", "Make sure your phone is connected to the IRIS_IOT Wi-Fi."))],
      offline: () => ["wifi-slash", L("Tidak Tersambung", "Not Connected"), H.NET(L("Tidak bisa menjangkau papan skor. Bisa jadi sinyal ponselmu lemah, atau PC sedang restart. Halaman mencoba lagi sendiri.", "Can't reach the scoreboard. Your phone's signal may be weak, or the PC may be restarting. The page tries again by itself."), L("Ponselmu terlepas dari Wi-Fi IRIS_IOT. Biasanya kamu terlalu jauh dari PC lab; halaman mencoba lagi sendiri.", "Your phone dropped off the IRIS_IOT Wi-Fi. Usually you are too far from the lab PC; the page tries again by itself.")), retry],
      restart: () => ["arrows-clockwise", L("Server perburuan dimulai ulang", "The hunt server is restarting"), L("Posisi dan klaim kalian aman. Halaman tersambung lagi sendiri.", "Your progress and claims are safe. The page reconnects by itself."), retry],
      ended: () => ["flag-checkered", L("Ronde selesai", "Round over"), L("Semua kelompok sudah menemukan beaconnya, atau asisten menutup ronde.", "Every group found its beacon, or an assistant closed the round."), html`<${Btn} kind="primary" iconEnd="arrow-right" onClick=${() => { H.dismissEnded(); H.go("results"); }}>${L("Lihat hasil", "See the results")}</${Btn}>`],
      rolled: () => ["calendar-blank", L("Sesi sudah berganti", "The session changed"), L("Sesi ini sudah lewat. Masuk lagi dengan NIM kalau kamu ikut sesi berikutnya.", "This session is over. Sign in again with your NIM if you're in the next one."), html`<${Btn} kind="primary" onClick=${() => { H.net.rolled = false; H.go("hunt"); H.set({}); }}>${L("Masuk lagi", "Sign in again")}</${Btn}>`],
      token: () => ["lock-key", L("Terlalu banyak percobaan", "Too many tries"), L("Sambungan ditutup karena terlalu banyak token salah dari jaringan ini. Tunggu beberapa menit, lalu muat ulang halaman.", "The connection closed because too many wrong tokens came from this network. Wait a few minutes, then reload the page."), html`<${Btn} icon="arrow-clockwise" onClick=${() => location.reload()}>${L("Muat ulang", "Reload")}</${Btn}>`],
    }[kind]();
    return html`<${H.Shell}><${H.StateView} icon=${icon} title=${title} body=${body}>${action}</${H.StateView}></${H.Shell}>`;
  };
})();
