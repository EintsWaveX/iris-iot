/** Says that the page lost its connection, once two polls in a row have failed. */
import "./Display.css";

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
