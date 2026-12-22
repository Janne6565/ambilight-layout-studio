import type { ReactNode } from "react";

interface TableProps {
  readonly head: readonly string[];
  readonly rows: readonly { readonly key: string; readonly cells: readonly ReactNode[] }[];
}

/** Figures table: names on the left, numbers right-aligned. */
export function Table({ head, rows }: TableProps) {
  return (
    <table className="w-full text-[12px]">
      <thead>
        <tr className="border-line border-b text-muted">
          {head.map((text, index) => (
            <th key={text} scope="col" className={`py-1.5 font-normal ${index === 0 ? "text-left" : "text-right"}`}>
              {text}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className="border-line border-b last:border-b-0">
            {row.cells.map((cell, index) =>
              index === 0 ? (
                <th key={head[index]} scope="row" className="py-1.5 pr-2 text-left font-normal">
                  {cell}
                </th>
              ) : (
                <td key={head[index]} className="num py-1.5 text-right">
                  {cell}
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
