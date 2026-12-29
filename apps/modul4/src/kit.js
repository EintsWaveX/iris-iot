/* Perburuan LoRa IRIS: the shared kit: the store, the three languages, and
   the v2 controls of the IRIS site in Preact. Classic script: everything
   hangs off window.H so the screen files stay classic scripts too, and
   build.py can concatenate them into one offline page. */
(function () {
  const { html, useState, useEffect, useLayoutEffect, useRef } = window.htmPreact;
  const H = (window.H = window.H || {});

  /* ---------------------------------------------------------------- store */
  const listeners = new Set();
  const KEEP = ["lang", "theme", "sun", "sound", "vib"];
  const KEY = "iris_hunt_ui";
  const read = (k) => {
    try {
      return window.localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  };
  const write = (k, v) => {
    try {
      if (v === null) window.localStorage.removeItem(k);
      else window.localStorage.setItem(k, v);
    } catch (e) {
      /* a private window: the choice lasts until the tab closes */
    }
  };
  H.read = read;
  H.write = write;
  const saved = (() => {
    try {
      return JSON.parse(read(KEY) || "{}") || {};
    } catch (e) {
      return {};
    }
  })();
  const firstLang = () => {
    const q = new URLSearchParams(window.location.search).get("lang");
    if (q === "id" || q === "en" || q === "zh") return q;
    if (saved.lang === "id" || saved.lang === "en" || saved.lang === "zh") return saved.lang;
    const nav = (navigator.language || "id").toLowerCase();
    return nav.startsWith("zh") ? "zh" : nav.startsWith("en") ? "en" : "id";
  };
  const state = Object.assign(
    { theme: "dark", sun: false, sound: false, vib: true },
    saved,
    { lang: firstLang() },
  );
  H.state = state;
  H.set = (patch) => {
    Object.assign(state, typeof patch === "function" ? patch(state) : patch);
    const o = {};
    KEEP.forEach((k) => (o[k] = state[k]));
    write(KEY, JSON.stringify(o));
    listeners.forEach((f) => f());
  };
  H.useStore = () => {
    const [, force] = useState(0);
    useEffect(() => {
      const f = () => force((n) => n + 1);
      listeners.add(f);
      return () => listeners.delete(f);
    }, []);
    return state;
  };

  /* Copy: L("Indonesia", "English"). In Mandarin the English text is the
     key into window.HUNT_ZH (src/i18n/zh.json). Strings built from template
     literals match a pattern key where each ${...} became {0}, {1} and so
     on. A missing key falls back to English. */
  const ZHP = [];
  const zhCache = new Map();
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const Z = window.HUNT_ZH || {};
  Object.keys(Z).forEach((k) => {
    if (!/\{\d\}/.test(k)) return;
    const parts = k.split(/\{(\d)\}/);
    let re = "^";
    const order = [];
    parts.forEach((p, i) => (i % 2 ? ((re += "([\\s\\S]*?)"), order.push(+p)) : (re += esc(p))));
    ZHP.push({ re: new RegExp(re + "$"), order, zh: Z[k], fixed: k.replace(/\{\d\}/g, "").length });
  });
  ZHP.sort((a, b) => b.fixed - a.fixed);
  H.zh = (en) => {
    if (typeof en !== "string" || !en) return en;
    if (zhCache.has(en)) return zhCache.get(en);
    let out = Z[en];
    if (out === undefined) {
      for (const p of ZHP) {
        const m = en.match(p.re);
        if (m) {
          const caps = p.order.reduce((o, n, i) => ((o[n] = m[i + 1]), o), {});
          out = p.zh.replace(/\{(\d)\}/g, (_, n) => {
            const c = caps[n] != null ? caps[n] : "";
            return Z[c] !== undefined ? Z[c] : c;
          });
          break;
        }
      }
    }
    if (out === undefined) out = en;
    zhCache.set(en, out);
    return out;
  };
  H.L = (id, en) => (state.lang === "en" ? en : state.lang === "zh" ? H.zh(en) : id);
  const L = H.L;
  /* Title case for headers, tabs, buttons and menu items. Short joiners
     stay lower case unless they open the title. Codes and numbers are left
     alone. Hints and body text stay in sentence case. */
  const JOIN = new Set(["dan", "di", "ke", "dari", "per", "untuk", "atau", "yang", "dengan", "pada", "oleh", "bagi",
    "a", "an", "the", "and", "or", "but", "of", "to", "for", "in", "on", "at", "by", "with", "from", "vs"]);
  H.title = (str) => {
    if (typeof str !== "string" || state.lang === "zh") return str;
    let first = true;
    let num = false;
    return str.replace(/[^\s]+/g, (w) => {
      const lead = first;
      const unit = num && w === "m"; /* "1 m" stays a metre */
      num = /^\d+$/.test(w);
      if (unit) return w;
      first = /[:·.!?]$/.test(w) || w === "·";
      /* "8-facing" reads "8-Facing": a number joined to a word */
      const nw = w.match(/^(\d+-)([a-z])(.*)$/);
      if (nw) return nw[1] + nw[2].toUpperCase() + nw[3];
      const m = w.match(/^([("“']*)([a-zà-ɏ][a-zà-ɏ'’]*)(.*)$/);
      if (!m || /[0-9_@/]/.test(w)) return w;
      if (!lead && JOIN.has(m[2])) return w;
      return m[1] + m[2][0].toUpperCase() + m[2].slice(1) + m[3];
    });
  };
  H.T = (id, en) => H.title(L(id, en));
  const tc = (c) => (typeof c === "string" ? H.title(c) : Array.isArray(c) ? c.map(tc) : c);

  /* ---------------------------------------------------------- formatting */
  H.locale = () => (state.lang === "en" ? "en-GB" : state.lang === "zh" ? "zh-CN" : "id-ID");
  H.fmt = (v, dp = 0) =>
    v == null || Number.isNaN(v) ? "·" : Number(v).toLocaleString(H.locale(), { minimumFractionDigits: dp, maximumFractionDigits: dp });
  H.hms = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
  };
  /* minutes and seconds of the hunt, "24:10" */
  H.ms = (sec) => {
    if (sec == null) return "·";
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
  };
  /* Dates always in full: "Kamis, 1 Oktober 2026" */
  H.tgl = (d) => {
    const y = d.getFullYear();
    const m = d.getMonth();
    const day = d.getDate();
    const wd = d.getDay();
    if (state.lang === "zh") return `${y}年${m + 1}月${day}日 ${["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"][wd]}`;
    const ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const IM = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    const EM = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return state.lang === "en" ? `${EN[wd]}, ${day} ${EM[m]} ${y}` : `${ID[wd]}, ${day} ${IM[m]} ${y}`;
  };
  H.modul = (n) => L(`Modul ${n}`, `Module ${n}`);
  H.kelompok = (n) => L(`Kelompok ${n}`, `Group ${n}`);
  H.menit = (n) => L(`${n} menit`, `${n} minutes`);
  H.cls = (...a) => a.filter(Boolean).join(" ");
  const cls = H.cls;

  /* the IRIS mark, inlined by build.py */
  H.LOGO = window.HUNT_LOGO || "";

  /* ---------------------------------------------------------------- icons */
  const PH = window.PH_ICONS || {};
  H.Icon = ({ n, class: klass }) => html`<svg class=${klass} viewBox="0 0 256 256" aria-hidden="true"><path d=${PH[n] || PH.x} /></svg>`;
  const Icon = H.Icon;

  /* ------------------------------------------------------------ primitives
     The web's own v2 markup (apps/web/src/components/v2), so its sheets dress it. */
  H.Btn = ({ kind, sm, icon, iconEnd, children, onClick, disabled, tip, pressed, type }) =>
    html`<button type=${type || "button"} class=${cls("btn", kind && "btn--" + kind, sm && "btn--small")} onClick=${onClick} disabled=${disabled} data-tip=${tip} aria-pressed=${pressed === undefined ? undefined : String(pressed)}>
      ${icon && html`<${Icon} n=${icon} />`}${tc(children)}${iconEnd && html`<${Icon} n=${iconEnd} />`}
    </button>`;
  /* Icon-only buttons always carry a tooltip and an aria-label */
  H.IconBtn = ({ icon, label, onClick, sm, pressed, disabled, class: klass }) =>
    html`<button type="button" class=${cls("icon-btn", sm && "icon-btn--sm", klass)} aria-label=${label} data-tip=${label} onClick=${onClick} disabled=${disabled} aria-pressed=${pressed === undefined ? undefined : String(pressed)}><${Icon} n=${icon} /></button>`;
  H.Badge = ({ tone, children }) => html`<span class=${"badge badge--" + (tone || "muted")}>${children}</span>`;
  H.Switch = ({ on, onChange, children }) =>
    html`<label class="switch hn-switch"><span>${children}</span><input type="checkbox" role="switch" checked=${!!on} onChange=${(e) => onChange(e.target.checked)} /></label>`;
  H.Bar = ({ p, label }) =>
    html`<span class="hn-bar" role="progressbar" aria-label=${label} aria-valuenow=${p} aria-valuemin="0" aria-valuemax="100"><i style=${`width:${p}%`}></i></span>`;
  H.Stepper = ({ value, min, max, step = 1, onChange, fmt, label }) => {
    const to = (v) => onChange(Math.min(max, Math.max(min, +v.toFixed(2))));
    return html`<div class="stepper" role="group" aria-label=${label}>
      <${H.IconBtn} sm icon="minus" label=${L("Kurangi", "Less")} disabled=${value <= min} onClick=${() => to(value - step)} />
      <b class="mono" aria-live="polite">${fmt ? fmt(value) : value}</b>
      <${H.IconBtn} sm icon="plus" label=${L("Tambah", "More")} disabled=${value >= max} onClick=${() => to(value + step)} />
    </div>`;
  };
  /* one choice out of a few */
  H.Seg = ({ value, items, onChange, label, class: klass }) =>
    html`<div class=${cls("seg", klass)} role="group" aria-label=${label}>
      ${items.map((t) => html`<button type="button" aria-pressed=${String(t.v === value)} lang=${t.lang} onClick=${() => onChange(t.v)}>${t.icon && html`<${Icon} n=${t.icon} />`}${H.title(t.l)}</button>`)}
    </div>`;
  /* one message in place of a screen: the icon, what is so, what to do */
  H.StateView = ({ icon, title, body, note, children }) =>
    html`<section class="hn-inf"><span class="hn-inf__i"><${Icon} n=${icon} /></span><h1>${title}</h1>
      <p class="hn-muted">${body}</p>${note && html`<p class="small">${note}</p>`}${children}</section>`;
  H.useInterval = (fn, ms) => {
    const r = useRef(fn);
    r.current = fn;
    useEffect(() => {
      if (ms == null) return;
      const id = setInterval(() => r.current(), ms);
      return () => clearInterval(id);
    }, [ms]);
  };
  H.useTick = (ms = 1000) => {
    const [, tick] = useState(0);
    H.useInterval(() => tick((n) => n + 1), ms);
  };

  /* ------------------------------------------------ dialogs, menus, toasts
     The browser's own dialog: focus stays inside, Esc closes the top one, and
     it stands above the page without a layer of ours. */
  H.Dialog = ({ title, desc, onClose, children, foot, size }) => {
    const box = useRef(null);
    const cb = useRef(onClose);
    cb.current = onClose;
    const close = () => box.current && box.current.close();
    const [opener] = useState(document.activeElement);
    const shut = useRef(false);
    useLayoutEffect(() => {
      /* also when the page around it changed and moved it: a moved dialog loses its place on top */
      const d = box.current;
      if (shut.current || d.matches(":modal")) return;
      d.removeAttribute("open");
      d.showModal();
    });
    useLayoutEffect(() => {
      const d = box.current;
      const gone = () => {
        shut.current = true;
        cb.current();
        if (opener && opener.isConnected) opener.focus({ preventScroll: true });
      };
      d.addEventListener("close", gone);
      return () => d.removeEventListener("close", gone);
    }, []);
    return html`<dialog class=${cls("dlg", size && "dlg--" + size)} ref=${box} aria-label=${title}><div class="dlg__in">
      <div class="dlg__head"><div><h2>${H.title(title)}</h2>${desc && html`<p class="small">${desc}</p>`}</div>
        <${H.IconBtn} sm icon="x" label=${L("Tutup", "Close")} onClick=${close} /></div>
      ${typeof children === "function" ? children(close) : children}
      ${foot && html`<div class="dlg__acts">${foot(close)}</div>`}
    </div></dialog>`;
  };
  /* A question with a way back. onOk runs after the dialog has closed. */
  H.Confirm = ({ title, body, okLabel, cancelLabel, danger, onOk, onClose }) =>
    html`<${H.Dialog} title=${title} onClose=${onClose}
      foot=${(c) => html`<${H.Btn} onClick=${c}>${cancelLabel || L("Batal", "Cancel")}</${H.Btn}><${H.Btn} kind=${danger ? "danger" : "primary"} onClick=${() => { c(); onOk(); }}>${okLabel}</${H.Btn}>`}><p>${body}</p></${H.Dialog}>`;

  /* A button with a panel under it. children(close) draws the panel; it stands
     fixed to the window, so a table that scrolls sideways cannot cut it. */
  H.Menu = ({ label, icon, text, sm, children }) => {
    const [at, setAt] = useState(null);
    const btn = useRef(null);
    const box = useRef(null);
    const close = () => setAt(null);
    const open = () => {
      const r = btn.current.getBoundingClientRect();
      setAt({ right: Math.max(8, document.documentElement.clientWidth - r.right), top: r.bottom + 6, up: window.innerHeight - r.top + 6, over: r.top - 14, under: window.innerHeight - r.bottom - 14 });
    };
    useLayoutEffect(() => {
      if (!at) return undefined;
      /* it opens towards the side with room */
      if (box.current.scrollHeight > at.under && at.over > at.under) Object.assign(box.current.style, { top: "auto", bottom: at.up + "px", maxHeight: at.over + "px" });
      const first = box.current.querySelector("a, button, input");
      if (first) first.focus({ preventScroll: true });
      const away = (e) => !box.current.contains(e.target) && !btn.current.contains(e.target) && close();
      const key = (e) => {
        if (e.key === "Escape") {
          close();
          btn.current.focus();
        }
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        const list = [...box.current.querySelectorAll("a, button, input")];
        const i = list.indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : -1);
        list[(i + list.length) % list.length].focus();
        e.preventDefault();
      };
      document.addEventListener("pointerdown", away, true);
      document.addEventListener("keydown", key);
      window.addEventListener("resize", close);
      window.addEventListener("scroll", close, { passive: true });
      return () => {
        document.removeEventListener("pointerdown", away, true);
        document.removeEventListener("keydown", key);
        window.removeEventListener("resize", close);
        window.removeEventListener("scroll", close);
      };
    }, [at]);
    const on = { ref: btn, "aria-expanded": String(!!at), "aria-haspopup": "true", onClick: () => (at ? close() : open()) };
    return html`${text
      ? html`<button type="button" class="btn" ...${on}>${H.title(text)}<${Icon} n="caret-down" /></button>`
      : html`<button type="button" class=${cls("icon-btn", sm && "icon-btn--sm")} aria-label=${label} data-tip=${at ? "" : label} ...${on}><${Icon} n=${icon} /></button>`}
      ${at && html`<div class="menu11 hn-menu" ref=${box} role="group" aria-label=${label || text} style=${`right:${at.right}px;top:${at.top}px;max-height:${at.under}px`}>${children(close)}</div>`}`;
  };
  H.MenuItem = ({ icon, children, note, onClick, href, danger, ...rest }) => {
    const inner = html`<${Icon} n=${icon} /><span>${tc(children)}</span>${note && html`<span class="small">${note}</span>`}`;
    const klass = cls("menu11__i", danger && "hn-merah");
    return href ? html`<a class=${klass} href=${href} ...${rest}>${inner}</a>` : html`<button type="button" class=${klass} onClick=${onClick} ...${rest}>${inner}</button>`;
  };

  H.Card = ({ title, sub, action, class: klass, children }) => html`
    <section class=${cls("card", klass)}>
      <div class="card__head"><h2>${H.title(title)}</h2>${action || (sub && html`<span class="small">${sub}</span>`)}</div>
      ${children}
    </section>`;
  /* a name with its value, in a row of figures; `on` makes it a button */
  H.Fig = ({ label, value, children }) => html`<div><dt>${label}</dt><dd class="mono">${value}${children}</dd></div>`;
  H.GroupChips = ({ ids, value, onPick, label }) =>
    html`<${H.Seg} class="hn-gseg" value=${value} onChange=${onPick} label=${label} items=${ids.map((n) => ({ v: n, l: H.gname(n) }))} />`;

  /* A toast or a tooltip has to stand above an open dialog too: a popover does,
     and each new one goes on top. A browser without popovers shows it under. */
  const onTop = (el) => {
    if (!el || !el.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    el.showPopover();
  };
  let pushToast = () => {};
  H.toast = (msg, opts) => pushToast(msg, opts || {});
  H.Toasts = () => {
    const [list, setList] = useState([]);
    const box = useRef(null);
    pushToast = (msg, opts) => {
      const id = Math.random();
      setList((l) => [...l.slice(-3), { id, msg, ...opts }]);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), opts.ms || 4200);
    };
    const last = list.length && list[list.length - 1].id;
    useLayoutEffect(() => onTop(box.current), [last]);
    return html`<div class="toast-host hn-toasts" popover="manual" ref=${box} role="status" aria-live="polite">
      ${list.map((t) => html`<div class="toast" data-shown="" data-tone=${t.tone} key=${t.id}><${Icon} class="toast__icon" n=${t.icon || (t.tone === "warn" ? "warning" : "check-circle")} /><p class="toast__msg">${t.msg}</p></div>`)}
    </div>`;
  };

  /* A tooltip for every [data-tip], after a short rest of the pointer or on
     keyboard focus. A finger never opens one: the label is on the page. */
  H.TipLayer = () => {
    const [t, setT] = useState(null);
    const box = useRef(null);
    useEffect(() => {
      let cur = null;
      let timer = 0;
      const hide = () => {
        clearTimeout(timer);
        cur = null;
        setT(null);
      };
      const show = (el, wait) => {
        clearTimeout(timer);
        cur = el;
        timer = setTimeout(() => el.isConnected && setT({ r: el.getBoundingClientRect(), text: el.getAttribute("data-tip") }), wait);
      };
      const at = (e) => (e.target.closest ? e.target.closest("[data-tip]") : null);
      const over = (e) => {
        if (e.pointerType === "touch") return;
        const el = at(e);
        if (el === cur) return;
        if (el && el.getAttribute("data-tip")) show(el, 350);
        else hide();
      };
      const focus = (e) => at(e) && e.target.matches(":focus-visible") && e.target.getAttribute("data-tip") && show(e.target, 0);
      const D = document;
      D.addEventListener("pointerover", over);
      D.addEventListener("focusin", focus);
      ["focusout", "pointerdown", "keydown"].forEach((k) => D.addEventListener(k, hide));
      D.addEventListener("scroll", hide, true);
      return () => {
        D.removeEventListener("pointerover", over);
        D.removeEventListener("focusin", focus);
        ["focusout", "pointerdown", "keydown"].forEach((k) => D.removeEventListener(k, hide));
        D.removeEventListener("scroll", hide, true);
      };
    }, []);
    useLayoutEffect(() => {
      const el = box.current;
      if (!el || !t) return;
      onTop(el);
      const { r } = t;
      const left = Math.min(Math.max(8, r.left + r.width / 2 - el.offsetWidth / 2), document.documentElement.clientWidth - el.offsetWidth - 8);
      const above = r.top - el.offsetHeight - 8;
      el.style.left = left + "px";
      el.style.top = (above >= 8 ? above : r.bottom + 8) + "px";
    }, [t]);
    return t ? html`<div class="hn-tip" popover="manual" role="tooltip" ref=${box}>${t.text}</div>` : null;
  };

  H.LANGS = [{ v: "id", l: "ID" }, { v: "en", l: "EN" }, { v: "zh", l: "中文", lang: "zh-Hans" }];

  /* ------------------------------------------------------------- charts
     Inline SVG, one axis, 2px line, a light area wash, hairline grid and a
     crosshair with one tooltip. Every value is also in a stat. */
  const nice = (lo, hi) => {
    const span = hi - lo || 1;
    const step = Math.pow(10, Math.floor(Math.log10(span / 4)));
    const m = [1, 2, 2.5, 5, 10].find((x) => span / (x * step) <= 5) * step;
    const a = Math.floor(lo / m) * m;
    const b = Math.ceil(hi / m) * m;
    const ticks = [];
    for (let v = a; v <= b + m / 2; v += m) ticks.push(+v.toFixed(6));
    return { a, b, ticks };
  };
  /* data: [{t: epoch ms, v}] */
  H.LineChart = ({ data, unit, dp = 0, title, h = 190 }) => {
    const ref = useRef(null);
    const [hi, setHi] = useState(null);
    if (!data || data.length < 2)
      return html`<p class="small">${L("Belum cukup data untuk grafik. Tunggu beberapa detik.", "Not enough data for a chart yet. Wait a few seconds.")}</p>`;
    const vals = data.map((d) => d.v);
    const W = 640;
    const pad = { l: 46, r: 14, t: 12, b: 26 };
    const { a, b, ticks } = nice(Math.min(...vals), Math.max(...vals));
    const x = (i) => pad.l + (i / (data.length - 1)) * (W - pad.l - pad.r);
    const y = (v) => pad.t + (1 - (v - a) / (b - a || 1)) * (h - pad.t - pad.b);
    const path = vals.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join(" ");
    const area = path + ` L${x(data.length - 1)} ${h - pad.b} L${x(0)} ${h - pad.b} Z`;
    const clock = (t) => {
      const d = new Date(t);
      return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
    };
    const move = (e) => {
      const r = ref.current.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * W;
      const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (data.length - 1));
      setHi(Math.max(0, Math.min(data.length - 1, i)));
    };
    const xt = [0, Math.floor((data.length - 1) / 2), data.length - 1];
    return html`<figure class="hn-chart">
      <figcaption><b>${title}</b><span class="small">${unit}</span></figcaption>
      <div>
        <svg ref=${ref} viewBox=${`0 0 ${W} ${h}`} role="img" aria-label=${`${title || ""}, ${data.length} ${L("titik", "points")}`} onPointerMove=${move} onPointerLeave=${() => setHi(null)} tabindex="0"
          onKeyDown=${(e) => {
            if (e.key === "ArrowRight") setHi(Math.min(data.length - 1, (hi == null ? data.length - 2 : hi) + 1));
            if (e.key === "ArrowLeft") setHi(Math.max(0, (hi == null ? data.length : hi) - 1));
          }}>
          ${ticks.map((t) => html`<g><line class="hn-chart__grid" x1=${pad.l} x2=${W - pad.r} y1=${y(t)} y2=${y(t)} /><text class="hn-chart__tick" x=${pad.l - 8} y=${y(t) + 4} text-anchor="end">${H.fmt(t, dp && b - a < 5 ? 1 : 0)}</text></g>`)}
          <path class="hn-chart__area" d=${area} />
          <path class="hn-chart__line" d=${path} />
          ${xt.map((i) => html`<text class="hn-chart__tick" x=${x(i)} y=${h - 6} text-anchor=${i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"}>${clock(data[i].t)}</text>`)}
          <circle class="hn-chart__end" cx=${x(data.length - 1)} cy=${y(vals[vals.length - 1])} r="4.5" />
          ${hi != null && html`<g><line class="hn-chart__cross" x1=${x(hi)} x2=${x(hi)} y1=${pad.t} y2=${h - pad.b} /><circle class="hn-chart__dot" cx=${x(hi)} cy=${y(vals[hi])} r="5" /></g>`}
        </svg>
        ${hi != null && html`<div class="hn-chart__tip" style=${`left:${(x(hi) / W) * 100}%`} data-side=${hi > data.length * 0.6 ? "left" : "right"}>
          <b class="mono">${H.fmt(vals[hi], dp)} ${unit}</b><span class="small mono">${clock(data[hi].t)}</span></div>`}
      </div>
    </figure>`;
  };
})();
