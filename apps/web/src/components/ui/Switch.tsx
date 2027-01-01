import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<"input">, "onChange" | "checked"> & {
    checked: boolean;
    onChange(on: boolean): void;
    /** The words beside it; a bare <small> inside them is the hint */
    children?: ReactNode;
    /** The switch stands after its words instead of before */
    end?: boolean;
    className?: string;
};

/** A setting that is on or off, and changes at once (.switch). */
export default function Switch({ checked, onChange, children, end, className, ...rest }: Props) {
    const input = (
        <input {...rest} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    );
    return (
        <label className={className ? `switch ${className}` : "switch"}>
            {!end && input}
            {children}
            {end && input}
        </label>
    );
}
