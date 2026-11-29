import type { ReactNode } from "react"

export function SellerTable({
  headings,
  rows,
}: {
  headings: string[]
  rows: { id: string; cells: ReactNode[] }[]
}) {
  return (
    <div className="overflow-x-auto rounded-md border border-[#ded3c6]">
      <table className="w-full min-w-[520px] text-left text-sm">
        <thead className="bg-[#f1ede7] text-xs uppercase">
          {
            <tr>
              {headings.map((item) => (
                <th key={item} scope="col" className="p-3">
                  {item}
                </th>
              ))}
            </tr>
          }
        </thead>
        <tbody>
          {rows.map(({ id, cells }) => (
            <tr className="border-t border-[#ded3c6]" key={id}>
              {cells.map((cell, index) => (
                <td className="p-3" key={headings[index]}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td className="p-5" colSpan={headings.length}>
                Chưa có dữ liệu.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
