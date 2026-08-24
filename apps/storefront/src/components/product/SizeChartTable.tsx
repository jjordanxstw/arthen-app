import type { SizeChart } from "@arthen/contracts"
import { copy } from "@/copy"

/** Full size chart table below the product (spec §11.3). */
export function SizeChartTable({ chart }: { chart: SizeChart }) {
  return (
    <section className="sf-size-chart sf-container" data-hook="size-chart">
      <h2 className="sf-section-title">{copy.product.sizeChartTitle}</h2>
      <div className="sf-table-scroll">
        <table className="sf-table">
          <thead>
            <tr>
              {chart.columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chart.rows.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                {row.values.map((value, index) => (
                  <td key={`${row.label}-${chart.columns[index + 1] ?? index}`}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {chart.note ? (
        <div className="sf-size-chart-note">
          <h3>{copy.product.measuringNote}</h3>
          <p>{chart.note}</p>
        </div>
      ) : null}
    </section>
  )
}
