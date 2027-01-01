import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react";

/** A form field: its label, the control, a hint and an error, tied to the control by id (.fld). */
export default function Field({
    label,
    children,
    hint,
    error,
}: {
    label: string;
    children: ReactNode;
    hint?: string;
    error?: string;
}) {
    const own = useId();
    const child = isValidElement(children) ? (children as ReactElement<Record<string, unknown>>) : null;
    const id = (child?.props.id as string | undefined) ?? own;
    const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
    return (
        <div className="fld">
            <label htmlFor={id}>{label}</label>
            {child
                ? cloneElement(child, {
                      id,
                      "aria-describedby": described,
                      "aria-invalid": error ? true : undefined,
                  })
                : children}
            {hint && (
                <p className="small" id={`${id}-hint`}>
                    {hint}
                </p>
            )}
            {error && (
                <p className="fld__error" id={`${id}-error`} role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}
