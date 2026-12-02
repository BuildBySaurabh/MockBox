import { CopyButton } from "@/components/CopyButton";

export function CodeBlock({ title, text, empty = "Empty" }: { title: string; text: string; empty?: string }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-line bg-bg">
      <div className="flex items-center justify-between border-b border-line py-1 pl-3 pr-1">
        <span className="text-xs text-muted">{title}</span>
        <CopyButton text={text} />
      </div>
      {text ? (
        <pre tabIndex={0} className="max-h-96 overflow-auto p-3 font-mono text-xs leading-relaxed">{text}</pre>
      ) : (
        <p className="p-3 text-muted">{empty}</p>
      )}
    </div>
  );
}
