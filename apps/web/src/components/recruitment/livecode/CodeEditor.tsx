/**
 * The Live Coding editor (EXAM-ENGINE 9.3): CodeMirror 6 with the C++ grammar in the site's code colours, closing pairs, C
 * suggestions and no spelling or grammar lines (cmAssist.ts), ligatures off (JetBrains Mono turns <= into one glyph, which is
 * wrong in an exam). Loaded on demand so CodeMirror stays out of the test page's first bundle.
 */
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, HighlightStyle, indentOnInput, syntaxHighlighting } from "@codemirror/language";
import { Annotation, EditorState } from "@codemirror/state";
import { drawSelection, EditorView, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { useEffect, useRef } from "react";
import { codeAssist, cSupport } from "./cmAssist";

const css = (v: string, fallback: string) => `var(${v}, ${fallback})`;

export const cmTheme = EditorView.theme({
    "&": {
        color: css("--text", "#e8e9f2"),
        backgroundColor: "transparent",
        fontSize: "13px",
        height: "100%",
    },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": {
        fontFamily: "var(--font-mono, 'JetBrains Mono', ui-monospace, monospace)",
        lineHeight: "1.55",
        fontVariantLigatures: "none",
        fontFeatureSettings: '"liga" 0, "calt" 0',
    },
    ".cm-content": { caretColor: css("--accent", "#7c8cff"), padding: "10px 0" },
    ".cm-cursor": { borderLeftColor: css("--accent", "#7c8cff") },
    ".cm-gutters": {
        backgroundColor: "transparent",
        color: css("--text-faint", "#7d8099"),
        border: "none",
    },
    ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--text) 5%, transparent)" },
    ".cm-activeLineGutter": { backgroundColor: "transparent", color: css("--text", "#e8e9f2") },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
        backgroundColor: "color-mix(in srgb, var(--accent) 28%, transparent) !important",
    },
    ".cm-matchingBracket": {
        backgroundColor: "color-mix(in srgb, var(--accent) 22%, transparent)",
        outline: "none",
    },
});

export const cmHighlight = HighlightStyle.define([
    {
        tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.modifier],
        color: "var(--syn-keyword, #c3a6ff)",
    },
    { tag: [t.typeName, t.className, t.namespace], color: "var(--syn-type, #6fd6e3)" },
    { tag: [t.string, t.special(t.string), t.character], color: "var(--syn-string, #8fe3b0)" },
    { tag: [t.number, t.bool, t.null], color: "var(--syn-number, #f5c77e)" },
    {
        tag: [t.function(t.variableName), t.function(t.propertyName)],
        color: "var(--syn-func, #7cc4ff)",
    },
    { tag: [t.processingInstruction, t.meta], color: "var(--syn-preproc, #ff9ecf)" },
    {
        tag: [t.standard(t.variableName), t.constant(t.variableName), t.macroName],
        color: "var(--syn-const, #ffb38a)",
    },
    {
        tag: [t.comment, t.lineComment, t.blockComment],
        color: "var(--syn-comment, #7d8099)",
        fontStyle: "italic",
    },
]);

/** Set on a change that came from outside, so it is not reported back as typing */
const dariLuar = Annotation.define<boolean>();

export default function CodeEditor({
    value,
    onChange,
    ariaLabel,
}: {
    value: string;
    onChange: (v: string) => void;
    ariaLabel: string;
}) {
    const host = useRef<HTMLDivElement | null>(null);
    const view = useRef<EditorView | null>(null);
    const change = useRef(onChange);
    change.current = onChange;

    useEffect(() => {
        if (!host.current) return;
        const v = new EditorView({
            parent: host.current,
            state: EditorState.create({
                doc: value,
                extensions: [
                    lineNumbers(),
                    history(),
                    drawSelection(),
                    indentOnInput(),
                    bracketMatching(),
                    highlightActiveLine(),
                    codeAssist(),
                    keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
                    cSupport(),
                    syntaxHighlighting(cmHighlight),
                    cmTheme,
                    EditorView.contentAttributes.of({ "aria-label": ariaLabel }),
                    EditorView.updateListener.of((u) => {
                        if (u.docChanged && !u.transactions.some((t) => t.annotation(dariLuar)))
                            change.current(u.state.doc.toString());
                    }),
                ],
            }),
        });
        view.current = v;
        return () => {
            v.destroy();
            view.current = null;
        };
        // The editor is made once; a new value is pushed in below.
    }, []);

    // A new value from outside (start over, the code of another device): the seat can still undo it.
    useEffect(() => {
        const v = view.current;
        const now = v?.state.doc.toString();
        if (v && now !== value)
            v.dispatch({
                changes: { from: 0, to: now!.length, insert: value },
                annotations: dariLuar.of(true),
            });
    }, [value]);

    return <div ref={host} className="lccode" />;
}
