import { useHold } from "../ui/useHold";

/** An act confirmed by holding (pointer, Space or Enter) for `ms`; the fill sweeps while held (.btn--hold). Red, for what is hard to take back; `utama` for a step that is only meant to be deliberate, `biasa` for one that is easily undone. */
export default function HoldButton({
    label,
    onHeld,
    ms = 1200,
    disabled,
    utama,
    biasa,
}: {
    label: string;
    onHeld(): void;
    ms?: number;
    disabled?: boolean;
    utama?: boolean;
    biasa?: boolean;
}) {
    const { holding, handlers } = useHold(ms, onHeld, disabled);
    const nada = utama ? " btn--hold-utama" : biasa ? " btn--hold-biasa" : "";
    return (
        <button
            type="button"
            className={`btn btn--hold${nada}${holding ? " holding" : ""}`}
            disabled={disabled}
            {...handlers}
        >
            <i aria-hidden="true" style={ms === 1200 ? undefined : { transitionDuration: `${ms}ms` }} />
            <span>{label}</span>
        </button>
    );
}
