/**
 * The foreground smoke (DECISIONS 33, styles/v2/backdrop.css): three bands of mist along the bottom of the screen. While
 * the footer is in view the bottom band sinks away and the same band, turned on its side, eases in along the left and right
 * edges. Never on a full-screen page: an exam room or QR wall (html[data-sky="off"]) or the Kuis (html[data-footer="off"]).
 * Reduced motion keeps it still and Low Detail removes it, both in CSS. Returns a cleanup for the next page load.
 */
export function mountSmoke(): () => void {
  const html = document.documentElement;
  if (
    html.dataset.sky === "off" ||
    html.dataset.footer === "off" ||
    document.querySelector("[data-smoke]")
  )
    return () => {};

  const holder = document.createElement("div");
  holder.className = "v2"; // the v2 styles apply only under .v2 (DECISIONS 42)
  holder.dataset.smoke = "";
  const [bottom, ...sides] = ["", "smoke--l smoke--off", "smoke--r smoke--off"].map((more) => {
    const band = document.createElement("div");
    band.className = `smoke ${more}`.trim();
    band.setAttribute("aria-hidden", "true");
    band.append(...[1, 2, 3].map(() => document.createElement("i")));
    return band;
  });
  holder.append(bottom!, ...sides);
  document.body.append(holder);

  const footer = document.querySelector(".ftr");
  const watch = new IntersectionObserver(([e]) => {
    bottom!.classList.toggle("smoke--off", e!.isIntersecting);
    for (const s of sides) s.classList.toggle("smoke--off", !e!.isIntersecting);
  });
  if (footer) watch.observe(footer);
  return () => {
    watch.disconnect();
    holder.remove();
  };
}
