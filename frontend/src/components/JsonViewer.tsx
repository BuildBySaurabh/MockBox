import { ChevronDown, ChevronRight } from "lucide-react";
import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { CopyButton } from "@/components/CopyButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/utils/cn";
import { formatJsonLossless } from "@/utils/format";
import { childPath, searchJson } from "@/utils/jsonSearch";

const TREE_LIMIT = 500_000;
const TEXT_CHUNK = 50_000;
const CHILD_CHUNK = 100;

const TOKEN = /("(?:[^"\\]|\\.)*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

function highlight(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    out.push(text.slice(last, m.index));
    const tone = m[1] ? (m[2] ? "text-info" : "text-ok") : "text-warn";
    out.push(<span key={m.index} className={tone}>{m[1] ?? m[0]}</span>);
    if (m[2]) out.push(m[2]);
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

/** Shows large text in slices so a big payload cannot freeze the page. */
export function LargeText({ text, json = false }: { text: string; json?: boolean }) {
  const [limit, setLimit] = useState(TEXT_CHUNK);
  const slice = text.slice(0, limit);
  const content = useMemo(() => (json ? highlight(slice) : slice), [slice, json]);
  return (
    <div>
      <pre tabIndex={0} className="max-h-[28rem] overflow-auto whitespace-pre-wrap break-all p-3 font-mono text-xs leading-relaxed">{content}</pre>
      {text.length > limit && (
        <div className="border-t border-line p-2">
          <Button size="sm" onClick={() => setLimit(limit + TEXT_CHUNK)}>
            Show more ({(text.length - limit).toLocaleString()} characters left)
          </Button>
        </div>
      )}
    </div>
  );
}

interface NodeProps {
  name: string | null;
  value: unknown;
  path: string;
  depth: number;
  openDepth: number;
  search: ReturnType<typeof searchJson>;
}

function Node({ name, value, path, depth, openDepth, search }: NodeProps) {
  const [chosen, setChosen] = useState<boolean>();
  const [shown, setShown] = useState(CHILD_CHUNK);
  const isObject = typeof value === "object" && value !== null;
  const matched = search.matches.has(path);
  const open = chosen ?? (search.open.has(path) || depth < openDepth);
  const label = name !== null && <span className="text-info">{name}: </span>;
  const mark = cn("rounded px-1", matched && "bg-warn/20");

  if (!isObject) {
    return (
      <li className={cn(mark, "break-all pl-5")}>
        {label}
        <span className={typeof value === "string" ? "text-ok" : "text-warn"}>{JSON.stringify(value)}</span>
      </li>
    );
  }
  const entries = Object.entries(value);
  const [start, end] = Array.isArray(value) ? ["[", "]"] : ["{", "}"];
  // A match beyond the first chunk must still be visible.
  const lastMatch = open && search.matches.size
    ? entries.reduce((last, [k], i) => {
        const p = childPath(path, k);
        return search.matches.has(p) || search.open.has(p) ? i : last;
      }, -1)
    : -1;
  const visible = Math.max(shown, lastMatch + 1);
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setChosen(!open)} className={cn(mark, "flex items-center gap-1 text-left")}>
        {open ? <ChevronDown className="size-3 shrink-0" /> : <ChevronRight className="size-3 shrink-0" />}
        <span>{label}{start}{!open && `…${end}`} <span className="text-muted">{entries.length} {entries.length === 1 ? "item" : "items"}</span></span>
      </button>
      {open && (
        <>
          <ul className="ml-1.5 border-l border-line pl-3">
            {entries.slice(0, visible).map(([k, v]) => (
              <Node key={k} name={k} value={v} path={childPath(path, k)} depth={depth + 1} openDepth={openDepth} search={search} />
            ))}
            {entries.length > visible && (
              <li><Button size="sm" variant="ghost" onClick={() => setShown(visible + CHILD_CHUNK)}>Show more of {entries.length - visible}</Button></li>
            )}
          </ul>
          <div className="pl-5">{end}</div>
        </>
      )}
    </li>
  );
}

export function JsonViewer({ text }: { text: string }) {
  const parsed = useMemo(() => {
    try { return { value: JSON.parse(text) as unknown }; } catch { return null; }
  }, [text]);
  // The tree uses JavaScript numbers, which cannot hold very large integers exactly.
  const hasLongNumbers = useMemo(() => /[:[,]\s*-?\d{16,}/.test(text), [text]);
  const formatted = useMemo(() => (parsed ? formatJsonLossless(text) : text), [parsed, text]);
  const treeAllowed = parsed !== null && text.length <= TREE_LIMIT;
  const [view, setView] = useState<"tree" | "text">(treeAllowed && !hasLongNumbers ? "tree" : "text");
  const [term, setTerm] = useState("");
  const deferred = useDeferredValue(term);
  const search = useMemo(() => searchJson(parsed?.value, deferred), [parsed, deferred]);
  const [reset, setReset] = useState({ depth: 2, version: 0 });

  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-line bg-bg">
      <div className="flex flex-wrap items-center gap-1 border-b border-line p-1.5">
        {treeAllowed && (["tree", "text"] as const).map((v) => (
          <Button key={v} size="sm" variant={view === v ? "secondary" : "ghost"} aria-pressed={view === v} onClick={() => setView(v)}>
            {v === "tree" ? "Tree" : "Pretty"}
          </Button>
        ))}
        {view === "tree" && treeAllowed && (
          <>
            <Input aria-label="Search within JSON" placeholder="Search keys and values" className="h-7 min-w-32 flex-1" value={term}
              onChange={(e) => { setTerm(e.target.value); setReset((r) => ({ ...r, version: r.version + 1 })); }} />
            {deferred.trim() && <span role="status" className="text-xs text-muted">{search.matches.size}{search.capped ? "+" : ""} matches</span>}
            {text.length < 50_000 && <Button size="sm" variant="ghost" onClick={() => setReset((r) => ({ depth: 100, version: r.version + 1 }))}>Expand all</Button>}
            <Button size="sm" variant="ghost" onClick={() => setReset((r) => ({ depth: 0, version: r.version + 1 }))}>Collapse all</Button>
          </>
        )}
        <span className="ml-auto"><CopyButton text={formatted} label="Copy JSON" /></span>
      </div>
      {hasLongNumbers && view === "tree" && <p className="px-3 pt-2 text-xs text-warn">Tree view may round very large numbers. Pretty view keeps every digit.</p>}
      {view === "tree" && treeAllowed ? (
        <ul className="max-h-[28rem] overflow-auto p-3 font-mono text-xs leading-relaxed">
          <Node key={reset.version} name={null} value={parsed.value} path="" depth={0} openDepth={reset.depth} search={search} />
        </ul>
      ) : <LargeText text={formatted} json={parsed !== null} />}
    </div>
  );
}
