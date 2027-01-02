import type { ComponentProps, ReactNode } from "react";
import type { Lang } from "../../lib/language";
import Stepper from "./Stepper";

type Props = Omit<ComponentProps<typeof Stepper>, "lang"> & { lang: Lang; name: string; hint?: ReactNode };

/** A setting that is a number: its name, a hint and a stepper that stays between `min` and `max`. */
export default function NumberRow({ name, hint, onChange, ...stepper }: Props) {
    const { min, max } = stepper;
    return (
        <div className="ed__row col-span-full" role="group" aria-label={name}>
            <span className="grid min-w-48 flex-1">
                <b>{name}</b>
                {hint && <span className="small m-0 text-muted">{hint}</span>}
            </span>
            <Stepper {...stepper} onChange={(n) => onChange(Math.min(max, Math.max(min, n)))} />
        </div>
    );
}
