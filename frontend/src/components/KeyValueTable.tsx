export function KeyValueTable({ rows, empty }: { rows: [string, string][]; empty: string }) {
  if (rows.length === 0) return <p className="text-muted">{empty}</p>;
  return (
    <table className="w-full table-fixed border-collapse font-mono text-xs">
      <tbody>
        {rows.map(([key, value], i) => (
          <tr key={`${key}-${i}`} className="border-b border-line last:border-0">
            <th scope="row" className="w-2/5 break-all py-1.5 pr-3 text-left align-top font-normal text-muted">{key}</th>
            <td className={`break-all py-1.5 ${value === "[REDACTED]" ? "text-warn" : ""}`}>{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
