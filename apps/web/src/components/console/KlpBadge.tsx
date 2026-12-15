/**
 * A group's SeeLabs KLP next to its name (parallel sessions, 2026-12-15): its members' own KLPs, so a
 * susulan group of students from several KLPs reads "KLP 12 · 15". Nothing when none is known.
 */
import Pill from "../ui/Pill";

export default function KlpBadge({ klp }: { klp?: string[] }) {
  if (!klp?.length) return null;
  return <Pill mono>{`KLP ${klp.join(" · ")}`}</Pill>;
}
