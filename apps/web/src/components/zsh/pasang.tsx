/** Puts the ZSH panel over whatever page is open. Loaded only by a browser that has opened /zsh (layouts/Base.astro). */
import { createRoot } from "react-dom/client";
import PanelZsh from "./PanelZsh";
import { pasangRekam } from "./rekam";
import { BUKA_LAGI } from "./zsh";

/** Set by opening /zsh: this browser gets the ZSH button on every page. */
export const TANDA = "zsh";
let kotak: HTMLElement | null = null;

export function pasangZsh(): void {
    if (kotak) return;
    pasangRekam();
    const k = document.createElement("div");
    kotak = k;
    k.className = "v2";
    document.body.append(k);
    // The ClientRouter replaces <body>; the panel and what was typed in it move along.
    const pindah = () => document.body.append(k);
    document.addEventListener("astro:after-swap", pindah);
    localStorage.setItem(TANDA, "1");
    const lagi = sessionStorage.getItem(BUKA_LAGI) !== null;
    sessionStorage.removeItem(BUKA_LAGI);
    const akar = createRoot(k);
    akar.render(
        <PanelZsh
            awal={lagi || /^\/zsh\/?$/.test(location.pathname)}
            onMati={() => {
                document.removeEventListener("astro:after-swap", pindah);
                localStorage.removeItem(TANDA);
                akar.unmount();
                k.remove();
                kotak = null;
            }}
        />,
    );
}
