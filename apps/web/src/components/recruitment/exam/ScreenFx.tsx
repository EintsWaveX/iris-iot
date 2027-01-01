/**
 * The exam pages' atmosphere (2026-11-07, the user's notes on the FITB screenshot): a few calm
 * sparkling stars in the margins, like the QR wall's but slower and fainter, and a glow along the
 * screen edges whose colour and speed follow the time the seat has left. Both are decorative
 * (aria-hidden, no pointer events) and sit behind the questions and dialogs; reduced motion gets a
 * still glow and no stars.
 */
import type { CSSProperties } from "react";
import { glowLevel, glowReach, glowShare, glowTint, glowTone } from "../../../lib/recruitment/glow";

/**
 * A glow around the screen edge. Its colour slides from green to red with the time left (never a
 * jump), it reaches deeper as time runs out, and it breathes slowly: the pace steps by level and is
 * calmer at the end than it used to be. `tint` is the seat's violation warning level (0 to 3): a
 * steady amber to red layer on top, no pulse, so a recorded violation is felt without a popup.
 */
export function EdgeGlow({
    left,
    total,
    frozen,
    tint = 0,
}: {
    left: number;
    total: number;
    /** Paused or not running: the glow holds still and dims */
    frozen: boolean;
    tint?: number;
}) {
    const tone = glowTone(glowShare(left, total));
    const vio = glowTint(tint);
    return (
        <div
            className="tes-cahaya"
            data-lv={glowLevel(left, total)}
            data-frozen={frozen || undefined}

            style={
                {
                    "--g": glowReach(left, total).toFixed(3),
                    "--c1": tone.c1,
                    "--c2": tone.c2,
                    "--a": tone.a,
                    ...(vio ? { "--vc": vio.c, "--va": vio.a, "--vr": `${vio.reach}px` } : {}),
                } as CSSProperties
            }
            aria-hidden="true"
        >
            {vio && <i />}
        </div>
    );
}
