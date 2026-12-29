/** One thing that waits: what, about which session, and what to do. */
import type { ReactNode } from "react";
import type { Icon } from "@phosphor-icons/react";

export default function Baris({
  Icon,
  info,
  judul,
  sub,
  children,
}: {
  Icon: Icon;
  /** Quieter: nothing of mine is late. */ info?: boolean;
  judul: ReactNode;
  sub?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className={`task task--${info ? "info" : "warn"}`}>
      <span className="task__ic">
        <Icon weight="fill" aria-hidden="true" />
      </span>
      <div className="task__b">
        <p className="task__t">{judul}</p>
        {sub && <p className="small">{sub}</p>}
        {children && <div className="acts">{children}</div>}
      </div>
    </li>
  );
}
