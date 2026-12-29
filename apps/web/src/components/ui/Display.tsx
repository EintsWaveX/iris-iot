/**
 * Small P8.7 display primitives that several islands share:
 *
 * - StateView: one empty / forbidden / error / offline block with an icon,
 *   title, body and optional actions (replaces the ad-hoc "Memuat…" and
 *   forbidden headings scattered across the islands)
 * - Skeleton: shimmer placeholder while data loads
 * - ProgressRing: a small conic ring with a centred label ("6/12")
 * - OfflineBanner / UpdatedAgo: poll health, from usePoll's state
 */
import { type CSSProperties, type ReactNode } from "react";
import { useAgeSeconds } from "../../lib/hooks";
import "./Display.css";

/* ------------------------------------------------------------ StateView */

type Tone = "accent" | "danger" | "warn" | "ok";

export function StateView({
  icon,
  title,
  body,
  actions,
  tone = "accent",
}: {
  icon: ReactNode;
  title: string;
  body?: ReactNode;
  actions?: ReactNode;
  tone?: Tone;
}) {
  return (
    <div
      className={`state-view state-view--${tone}`}
      role={tone === "danger" ? "alert" : undefined}
    >
      <div className="state-view__icon" aria-hidden="true">
        {icon}
      </div>
      <h2 className="state-view__title">{title}</h2>
      {body && <p className="state-view__body">{body}</p>}
      {actions && <div className="state-view__actions">{actions}</div>}
    </div>
  );
}

/* ------------------------------------------------------------- Skeleton */

export function Skeleton({
  width,
  height = 16,
  radius,
}: {
  width?: string | number;
  height?: string | number;
  radius?: string;
}) {
  return (
    <span className="skeleton" aria-hidden="true" style={{ width, height, borderRadius: radius }} />
  );
}

/* --------------------------------------------------------- ProgressRing */

export function ProgressRing({
  value,
  max,
  label,
  color = "var(--accent)",
  size = "md",
}: {
  value: number;
  max: number;
  label?: string;
  color?: string;
  size?: "md" | "lg";
}) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  const text = label ?? `${value}/${max}`;
  return (
    <span
      className={`ring ring--${size}`}
      role="img"
      aria-label={text}
      style={{ "--ring-p": pct, "--ring-c": color } as CSSProperties}
    >
      <span className="ring__label">{text}</span>
    </span>
  );
}

/* ------------------------------------------------ poll health indicators */

export function UpdatedAgo({
  since,
  template,
}: {
  since: number | null;
  template: (s: number) => string;
}) {
  const age = useAgeSeconds(since);
  if (age === null) return null;
  return <span className="updated-ago">{template(age)}</span>;
}

export function OfflineBanner({
  errors,
  text,
  retry,
  retryLabel,
}: {
  errors: number;
  text: string;
  retry: () => void;
  retryLabel: string;
}) {
  if (errors < 2) return null;
  return (
    <div className="offline-banner" role="status">
      <span>{text}</span>
      <button type="button" className="btn btn--ghost" onClick={retry}>
        {retryLabel}
      </button>
    </div>
  );
}
