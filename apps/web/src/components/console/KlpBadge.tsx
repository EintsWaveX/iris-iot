/**
 * A group's SeeLabs KLP next to its name (parallel sessions, 2026-12-15): its members' own KLPs, so a
 * susulan group of students from several KLPs reads "KLP 12 · 15". Nothing when none is known.
 */
import Badge from "../v2/Badge";

export default function KlpBadge({ klp }: { klp?: string[] }) {
    if (!klp?.length) return null;
    return (
        <Badge tone="muted">
            <span className="mono">{`KLP ${klp.join(" · ")}`}</span>
        </Badge>
    );
}
