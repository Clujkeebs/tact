export function DataTable({ caption, columns, rows, align = "right" }: { caption: string; columns: string[]; rows: (string | number)[][]; /** Words read from the left, numbers line up on the right. */ align?: "left" | "right" }) {
  const side = align === "right" ? "text-right" : "text-left";
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-collapse text-left text-sm">
        <caption className="mb-2 text-left text-sm text-muted">{caption}</caption>
        <thead>
          <tr className="border-b border-line">
            {columns.map((column, index) => <th key={column} scope="col" className={`py-2 pr-4 font-medium ${index ? side : ""}`}>{column}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]} className="border-b border-line/40">
              {row.map((cell, index) => index
                ? <td key={index} className={`py-2 pr-4 align-top tabular-nums ${side}`}>{cell}</td>
                : <th key={index} scope="row" className="py-2 pr-4 align-top font-normal">{cell}</th>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
