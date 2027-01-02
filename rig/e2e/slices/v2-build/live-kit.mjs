// Fake boards for the Live suites: a `navigator.serial` whose ports print the real sketches' lines (lib/live/serial-lines.ts).
// In the page: `__ports[i].emit(line)`, `__ports[i].pull()` (the cable comes out), `__pick(i)` (which port the chooser returns next),
// `__ports[i].busy = true` (another app holds it), `__ports[i].wrote` (what the page sent to the board). Asked for the raw REPL (Ctrl A) a port
// answers as a Pico: `__ports[i].file` is main.py's size, `lama` slows each statement (ms), `putusDi` pulls the cable at that write.
export const fakeSerial = (ctx) => ctx.addInitScript(() => {
  const port = (i) => {
    let ctl, buka = false, raw = false, kode = "", tulis = 0;
    const bilang = (x) => ctl?.enqueue(new TextEncoder().encode(x));
    const jalan = async () => {
      const w = /^f=open\('main\.py','(wb|ab)'\)\nf\.write\(b'(.*)'\)\n/s.exec(kode); let out = "";
      if (w) { if (++tulis === p.putusDi) return p.pull(); p.file = (w[1] === "wb" ? 0 : p.file) + [...w[2].matchAll(/\\x[0-9a-f]{2}|./gs)].length; }
      else if (kode.includes("os.stat('main.py')[6]")) out = `${p.file}\r\n`;
      kode = ""; if (p.lama) await new Promise((r) => setTimeout(r, p.lama));
      bilang(`OK${out}\x04\x04>`);
    };
    const masuk = (x) => { for (const c of x) {
      if (c === "\x01") { raw = true; kode = ""; tulis = 0; bilang("raw REPL; CTRL-B to exit\r\n>"); }
      else if (!raw) continue;
      else if (c === "\x02") raw = false;
      else if (c === "\x03") kode = "";
      else if (c === "\x04") void jalan();
      else kode += c;
    } };
    const p = {
      busy: false, file: 0, lama: 0, putusDi: 0, wrote: "", signals: 0, readable: null, writable: null,
      getInfo: () => ({ usbVendorId: 0x303a, usbProductId: 0x1001 + i }),
      async open() {
        if (p.busy || buka) throw new DOMException("Failed to open serial port.", "NetworkError");
        buka = true;
        p.readable = new ReadableStream({ start: (c) => { ctl = c; } });
        p.writable = new WritableStream({ write: (b) => { const x = new TextDecoder().decode(b); p.wrote += x; masuk(x); } });
      },
      async close() { buka = false; raw = false; p.readable = p.writable = null; },
      async setSignals() { p.signals++; },
      addEventListener() {}, removeEventListener() {},
      emit: (l) => { if (buka) ctl.enqueue(new TextEncoder().encode(l + "\r\n")); },
      pull: () => { if (buka) ctl.error(new DOMException("The device has been lost.", "NetworkError")); },
    };
    return p;
  };
  const ports = [port(0), port(1)]; let next = 0;
  window.__ports = ports; window.__pick = (i) => { next = i; };
  Object.defineProperty(Navigator.prototype, "serial", { configurable: true, get: () => ({ requestPort: async () => ports[next], getPorts: async () => [], addEventListener() {}, removeEventListener() {} }) });
});
export const noSerial = (ctx) => ctx.addInitScript(() => { delete Navigator.prototype.serial; });
const j = (s) => `[10:17:${String(s % 60).padStart(2, "0")}:`;
/** One round of what module `m`'s two boards print, as [board 0, board 1]. */
export const baris = (m, n) => ({
  1: [`${j(n)}196] Tombol berubah, mengirim status: ${n % 2}\n${j(n)}234] Echo dari Peripheral: ${n % 2} | Delay (round-trip): ${36 + (n % 5)} ms`, `${j(n)}215] Status dari Central: ${n % 2} | LED ${n % 2 ? "menyala" : "padam"}`],
  2: [`${j(n)}000] Kirim #${n}: {"seq":${n},"temp":27.3,"hum":61.2}\n${j(n)}041] Ack #${n} dari server: {"seq":${n},"at":"10:17:00:020"} | Delay (round-trip): ${38 + (n % 6)} ms`, ""],
  3: [`${j(n)}000] Posisi ${50 + (n % 30)} %, publish #${n}`, `${j(n)}0${41 + (n % 9)}] Topik iris/grup1/pot menerima sampel #${n} | Posisi: ${50 + (n % 30)} %`],
  4: [`${j(n)}000] Memancar paket #${n} (kelompok 1)`, `${j(n)}090] Paket #${n} | RSSI -${60 + (n % 12)} dBm (halus -${62 + (n % 8)}.4) | SNR 7.5 dB`],
})[m];
