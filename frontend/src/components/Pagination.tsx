import { Button } from "@/components/ui/button";

export function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (page: number) => void }) {
  if (totalPages <= 1 && page === 0) return null;
  return (
    <div className="flex items-center justify-between border-t border-line px-3 py-2 text-xs">
      <Button size="sm" disabled={page === 0} onClick={() => onChange(page - 1)}>Previous</Button>
      <span className="text-muted">Page {page + 1} of {Math.max(totalPages, 1)}</span>
      <Button size="sm" disabled={page + 1 >= totalPages} onClick={() => onChange(page + 1)}>Next</Button>
    </div>
  );
}
