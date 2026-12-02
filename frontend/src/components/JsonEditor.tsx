import { json } from "@codemirror/lang-json";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import CodeMirror from "@uiw/react-codemirror";
import { useMemo } from "react";

// CSS variables keep the colours correct when the theme changes.
const highlight = HighlightStyle.define([
  { tag: tags.propertyName, color: "var(--info)" },
  { tag: tags.string, color: "var(--ok)" },
  { tag: [tags.number, tags.bool, tags.null], color: "var(--warn)" },
]);

interface Props {
  value: string;
  onChange: (value: string) => void;
  label: string;
  disabled?: boolean;
  height?: string;
}

export default function JsonEditor({ value, onChange, label, disabled, height = "260px" }: Props) {
  const extensions = useMemo(
    () => [
      json(),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ "aria-label": label }),
      syntaxHighlighting(highlight),
      EditorView.theme({
        "&": { backgroundColor: "var(--bg)", color: "var(--fg)" },
        ".cm-content": { caretColor: "var(--fg)" },
        ".cm-cursor": { borderLeftColor: "var(--fg)" },
        ".cm-gutters": { backgroundColor: "var(--bg)", color: "var(--muted)", border: "none" },
        ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "color-mix(in srgb, var(--fg) 5%, transparent)" },
        "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": {
          backgroundColor: "color-mix(in srgb, var(--info) 30%, transparent)",
        },
      }),
    ],
    [label],
  );
  return (
    <CodeMirror
      value={value}
      height={height}
      theme="none"
      extensions={extensions}
      editable={!disabled}
      onChange={onChange}
      basicSetup={{ foldGutter: false, syntaxHighlighting: false }}
    />
  );
}
