/*
 * Applies the reader's display choices to <html> before the first paint, so a light-theme reader never sees a dark
 * flash. An external file on purpose: the CSP allows script-src 'self'.
 *
 *   data-theme      dark | light   from iris-theme (dark, light, system, matahari)
 *   data-bg         the background, from iris-bg (Arus unless chosen); data-bg-motion from iris-bg-motion (styles/v2/backdrop.css)
 *   data-keyhints   on when the reader asked to see shortcut keys on buttons (iris-keyhints, the "?" sheet)
 *
 * ClientRouter replaces <html>'s attributes on every navigation, so the same choices are stamped onto the incoming
 * document before the swap. window.IrisPrefs.apply() re-reads them after a change in the Tampilan menu.
 */
(function () {
    "use strict";

    function get(key) {
        try {
            return window.localStorage.getItem(key);
        } catch (e) {
            return null;
        }
    }

    function systemLight() {
        try {
            return window.matchMedia("(prefers-color-scheme: light)").matches;
        } catch (e) {
            return false;
        }
    }

    /*
     * Matahari: light while the sun is up over the lab (Gedung P, Telkom University, Bandung), from 10 minutes before
     * sunrise to 10 minutes after sunset. Sunrise and sunset come from the standard solar equations (the ones suncalc
     * uses), so no location is ever asked of the reader.
     */
    var LAB = { lat: -6.9147, lng: 107.6098 };
    var RAD = Math.PI / 180;
    var TWILIGHT = 10 * 60000;

    function sunIsUp() {
        var now = Date.now();
        var lw = RAD * -LAB.lng;
        var phi = RAD * LAB.lat;
        var d = now / 86400000 - 0.5 + 2440588 - 2451545;
        var n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
        var ds = 0.0009 + lw / (2 * Math.PI) + n;
        var M = RAD * (357.5291 + 0.98560028 * ds);
        var C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
        var L = M + C + RAD * 102.9372 + Math.PI;
        var dec = Math.asin(Math.sin(L) * Math.sin(RAD * 23.4397));
        var transit = 2451545 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
        var w = Math.acos((Math.sin(RAD * -0.833) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));
        var a = 0.0009 + (w + lw) / (2 * Math.PI) + n;
        var set = 2451545 + a + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
        var rise = transit - (set - transit);
        var toMs = function (j) {
            return (j + 0.5 - 2440588) * 86400000;
        };
        return now > toMs(rise) - TWILIGHT && now < toMs(set) + TWILIGHT;
    }

    function theme() {
        var p = get("iris-theme");
        if (p === "light" || p === "dark") return p;
        if (p === "system") return systemLight() ? "light" : "dark";
        if (p === "matahari") return sunIsUp() ? "light" : "dark";
        return "dark";
    }

    // Phone status bar and browser chrome follow the nav colour of the theme.
    var BAR = { dark: "#0a0c14", light: "#f6faff" };

    function apply(root) {
        var t = theme();
        root.setAttribute("data-theme", t);
        var bar = root.querySelector('meta[name="theme-color"]');
        if (bar) bar.setAttribute("content", BAR[t]);
        root.setAttribute("data-bg", get("iris-bg") || "current");
        root.setAttribute("data-bg-motion", get("iris-bg-motion") || "live");
        if (get("iris-keyhints") === "on") root.setAttribute("data-keyhints", "on");
        else root.removeAttribute("data-keyhints");
    }

    apply(document.documentElement);

    // Matahari: follow the sun, once a minute; a hidden tab skips the work.
    if (typeof window.setInterval === "function")
        window.setInterval(function () {
            if (get("iris-theme") === "matahari" && !document.hidden) apply(document.documentElement);
        }, 60000);

    window.IrisPrefs = {
        apply: function () {
            apply(document.documentElement);
        },
    };

    // Toast hydrates when the page is idle (Base.astro), so a toast raised before that waits here and is
    // shown by Toast.tsx as soon as it is up (anything older than a few seconds is dropped there).
    window.__toastAntre = [];
    if (!window.Toast) {
        window.Toast = {
            show: function () {
                window.__toastAntre.push({ t: Date.now(), a: Array.prototype.slice.call(arguments) });
            },
        };
    }

    document.addEventListener("astro:before-swap", function (e) {
        if (e.newDocument) apply(e.newDocument.documentElement);
    });
    document.addEventListener("astro:after-swap", function () {
        apply(document.documentElement);
    });
    try {
        window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", function () {
            if (get("iris-theme") === "system") apply(document.documentElement);
        });
    } catch (e) {
        /* old browser without MediaQueryList events: the next load catches up */
    }
})();
