/** The first few lines of a list, the rest on request. */
import { useState, type ReactNode } from "react";
import type { Lang } from "../../lib/kelas";
import { tri } from "../../lib/labels";

export default function Beberapa({
  className,
  awal = 5,
  lang,
  children,
}: {
  className?: string;
  awal?: number;
  lang: Lang;
  children: ReactNode[];
}) {
  const [semua, setSemua] = useState(false);
  return (
    <>
      <ul className={className}>{semua ? children : children.slice(0, awal)}</ul>
      {!semua && children.length > awal && (
        <button type="button" className="btn btn--small" onClick={() => setSemua(true)}>
          {tri(
            lang,
            `Lihat Semua (${children.length})`,
            `Show All (${children.length})`,
            `查看全部（${children.length}）`,
          )}
        </button>
      )}
    </>
  );
}
