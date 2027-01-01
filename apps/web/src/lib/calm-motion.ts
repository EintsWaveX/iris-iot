/**
 * True when nothing should be held back for an exit animation: reduced motion
 * asked for, or no browser to ask (tests, the server). Code that keeps something on screen while it fades out checks this
 * first and simply removes it when it is true.
 */
export function calmMotion(): boolean {
    return (
        typeof window === "undefined" ||
        typeof window.matchMedia !== "function" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
}
