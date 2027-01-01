/// <reference types="astro/client" />

/**
 * Ambient globals installed by the client-side scripts in
 * src/components/ui/*.astro. Declared once here rather than cast with
 * `as any` at every call site, so a typo in a call to window.Toast.show()
 * is still caught by the checker.
 */
interface Window {
    /** Toasts raised before the Toast island hydrated (public/theme-init.js, Toast.tsx). */
    __toastAntre?: Array<{ t: number; a: Parameters<NonNullable<Window["Toast"]>["show"]> }>;
    Toast?: {
        show(
            message: string,
            tone?: "info" | "ok" | "warn" | "danger",
            /** undo: a change that already applied can be taken back; the toast offers "Urungkan" for it */
            opts?: {
                action?: { label: string; onClick: () => void };
                duration?: number;
                undo?: () => void;
            },
        ): void;
    };
    // public/theme-init.js: stamps the theme and the key hints again
    IrisPrefs?: {
        apply(): void;
    };
}

// Phase 9 Stage 9: noVNC ships plain ES modules without types. Konsol PC
// (components/server/konsol/Layar.tsx) types the few members it uses.
declare module "@novnc/novnc" {
    const RFB: new (
        target: HTMLElement,
        channel: WebSocket | string,
        options?: { credentials?: { password?: string }; shared?: boolean },
    ) => unknown;
    export default RFB;
}
