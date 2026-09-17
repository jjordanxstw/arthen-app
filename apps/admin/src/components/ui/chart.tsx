import { type ReactNode, useId, useState } from "react"
import { cn } from "./cn"

/**
 * Charts, hand-drawn in SVG.
 *
 * No charting library: this admin forbids hardcoded visual values outside
 * `tokens.css` (scripts/check-tokens.mjs), and every library wants colours as
 * props. Drawing the marks here means colour stays in the stylesheet, where the
 * rule can see it, and the bundle stays the size it was.
 *
 * The palette is the brand's: achromatic, because every colour token in this
 * system is chroma-zero except the reserved status trio. Nothing here needs
 * categorical hues — every chart is either one series over time or a labelled
 * magnitude list, so identity always comes from a label, never from a colour.
 * Where two series appear (this period against the last), they separate on
 * lightness *and* a dash pattern, which is legible to every kind of colour
 * vision and in print.
 *
 * Conventions, applied throughout: 2px lines, recessive grid, no number on
 * every point, and a crosshair tooltip rather than a static label soup.
 */

// ── Geometry ────────────────────────────────────────────────────────

/** A 0–100 viewBox with room for the axis gutters, scaled by CSS. */
const VIEW = { w: 100, h: 42 } as const
const PAD = { top: 3, right: 2, bottom: 8, left: 2 } as const

const plot = {
  x0: PAD.left,
  x1: VIEW.w - PAD.right,
  y0: PAD.top,
  y1: VIEW.h - PAD.bottom,
}

const scaleX = (i: number, n: number): number =>
  n <= 1 ? (plot.x0 + plot.x1) / 2 : plot.x0 + (i / (n - 1)) * (plot.x1 - plot.x0)

const scaleY = (value: number, max: number): number =>
  max <= 0 ? plot.y1 : plot.y1 - (value / max) * (plot.y1 - plot.y0)

/** A line with no vertices reads as an axis; one point gets a dot instead. */
const linePath = (values: number[], max: number): string =>
  values
    .map((v, i) => `${i === 0 ? "M" : "L"}${scaleX(i, values.length)} ${scaleY(v, max)}`)
    .join(" ")

const areaPath = (values: number[], max: number): string =>
  `${linePath(values, max)} L${scaleX(values.length - 1, values.length)} ${plot.y1} L${scaleX(0, values.length)} ${plot.y1} Z`

// ── Sparkline ───────────────────────────────────────────────────────

export interface SparklineProps {
  values: number[]
  /** Described by the tile it sits in, so it is decorative on its own. */
  label?: string
  className?: string
}

/**
 * The trend inside a KPI tile. No axes, no labels, no hover — the number above
 * it is the fact, and this is only its shape.
 */
export function Sparkline({ values, label, className }: SparklineProps) {
  if (values.length === 0) return null
  const max = Math.max(...values, 1)
  return (
    <svg
      className={cn("chart-spark", className)}
      viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
      preserveAspectRatio="none"
      role={label ? "img" : "presentation"}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path className="chart-spark__area" d={areaPath(values, max)} />
      <path className="chart-spark__line" d={linePath(values, max)} />
    </svg>
  )
}

// ── Time series ─────────────────────────────────────────────────────

export interface SeriesSpec {
  label: string
  values: number[]
  /** The comparison series: lighter, dashed, drawn underneath. */
  muted?: boolean
}

export interface TimeChartProps {
  series: SeriesSpec[]
  /** One per index in `series[].values`. */
  labels: string[]
  /** Renders the tooltip value — money, count, whatever the caller means. */
  format: (value: number) => string
  area?: boolean
  /** Screen-reader table; always rendered, visually hidden. */
  caption: string
  className?: string
}

/**
 * One measure over time, optionally against the previous period.
 *
 * Never two different measures — a second y-scale makes any pair of lines look
 * related, which is the most common way a chart lies. Two measures means two
 * charts.
 */
export function TimeChart({
  series,
  labels,
  format,
  area = false,
  caption,
  className,
}: TimeChartProps) {
  const [hover, setHover] = useState<number | null>(null)
  const tableId = useId()
  const points = labels.length
  if (points === 0 || series.length === 0) return null

  // Both series share one scale — that is what makes them comparable.
  const max = Math.max(...series.flatMap((s) => s.values), 1)
  const primary = series.find((s) => !s.muted) ?? series[0]

  return (
    <figure className={cn("chart", className)}>
      <div
        className="chart__plot"
        onPointerLeave={() => setHover(null)}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          const ratio = (event.clientX - box.left) / box.width
          setHover(Math.min(points - 1, Math.max(0, Math.round(ratio * (points - 1)))))
        }}
      >
        <svg
          viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
          preserveAspectRatio="none"
          aria-describedby={tableId}
        >
          <title>{caption}</title>
          {/* Recessive baseline; no gridlines — the tooltip carries the values. */}
          <line className="chart__axis" x1={plot.x0} y1={plot.y1} x2={plot.x1} y2={plot.y1} />

          {series.map((s) => (
            <g key={s.label}>
              {area && !s.muted ? (
                <path className="chart__area" d={areaPath(s.values, max)} />
              ) : null}
              <path
                className={cn("chart__line", s.muted && "chart__line--muted")}
                d={linePath(s.values, max)}
              />
            </g>
          ))}

          {hover !== null ? (
            <>
              <line
                className="chart__crosshair"
                x1={scaleX(hover, points)}
                y1={plot.y0}
                x2={scaleX(hover, points)}
                y2={plot.y1}
              />
              {series.map((s) => (
                <circle
                  key={s.label}
                  className={cn("chart__dot", s.muted && "chart__dot--muted")}
                  cx={scaleX(hover, points)}
                  cy={scaleY(s.values[hover] ?? 0, max)}
                  r={1.2}
                />
              ))}
            </>
          ) : null}
        </svg>

        {hover !== null ? (
          <div
            className="chart__tooltip"
            style={{ left: `${(hover / Math.max(points - 1, 1)) * 100}%` }}
            role="status"
          >
            <span className="chart__tooltip-day">{labels[hover]}</span>
            {series.map((s) => (
              <span className="chart__tooltip-row" key={s.label}>
                <span
                  className={cn("chart__swatch", s.muted && "chart__swatch--muted")}
                  aria-hidden="true"
                />
                <span className="muted">{s.label}</span>
                <span className="num">{format(s.values[hover] ?? 0)}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <figcaption className="chart__foot">
        {series.length > 1 ? (
          <ul className="chart__legend">
            {series.map((s) => (
              <li key={s.label}>
                <span
                  className={cn("chart__swatch", s.muted && "chart__swatch--muted")}
                  aria-hidden="true"
                />
                {s.label}
              </li>
            ))}
          </ul>
        ) : null}
        <span className="chart__range">
          <span>{labels[0]}</span>
          <span>{labels.at(-1)}</span>
        </span>
      </figcaption>

      {/* The same numbers, reachable without seeing the plot. Wrapped in a
          block: a table treats height as a minimum, so `.sr-only` on the
          table itself renders 800px of rows off the bottom of the page — and
          pushes the sticky sidebar off-screen with them. */}
      <div className="sr-only" id={tableId}>
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              {series.map((s) => (
                <th scope="col" key={s.label}>
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((day, i) => (
              <tr key={day}>
                <th scope="row">{day}</th>
                {series.map((s) => (
                  <td key={s.label}>{format(s.values[i] ?? 0)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <span className="sr-only">{`Latest ${primary?.label}: ${format(primary?.values.at(-1) ?? 0)}`}</span>
    </figure>
  )
}

// ── Magnitude lists ─────────────────────────────────────────────────

export interface BarListRow {
  label: ReactNode
  value: number
  /** What to print beside the bar. Defaults to the raw value. */
  display?: ReactNode
  /** A second line under the label — a SKU, a share, a subtitle. */
  meta?: ReactNode
  tone?: "ink" | "success" | "warn" | "danger"
}

export interface BarListProps {
  rows: BarListRow[]
  /** Fixed ceiling, when several lists must share a scale. */
  max?: number
  emptyMessage: string
  className?: string
}

/**
 * Ranked magnitudes: top products, sizes, provinces, sources.
 *
 * A bar list rather than a pie for every part-to-whole here. Reading a pie
 * means comparing angles; reading this means comparing lengths against a
 * shared baseline, with the label and the number already written down.
 */
export function BarList({ rows, max, emptyMessage, className }: BarListProps) {
  if (rows.length === 0) return <p className="muted">{emptyMessage}</p>
  const ceiling = max ?? Math.max(...rows.map((r) => r.value), 1)
  return (
    <ol className={cn("bar-list", className)}>
      {rows.map((row, i) => (
        <li className="bar-list__row" key={typeof row.label === "string" ? row.label : i}>
          <div className="bar-list__head">
            <span className="bar-list__label">
              {row.label}
              {row.meta ? <span className="bar-list__meta">{row.meta}</span> : null}
            </span>
            <span className="bar-list__value num">{row.display ?? row.value}</span>
          </div>
          <div className="bar-list__track">
            <div
              className={cn("bar-list__fill", row.tone && `bar-list__fill--${row.tone}`)}
              style={{
                inlineSize: `${Math.max((row.value / ceiling) * 100, row.value > 0 ? 2 : 0)}%`,
              }}
            />
          </div>
        </li>
      ))}
    </ol>
  )
}

// ── Funnel ──────────────────────────────────────────────────────────

export interface FunnelStage {
  label: string
  count: number
}

export interface FunnelProps {
  stages: FunnelStage[]
  emptyMessage: string
}

/**
 * Ordered stages, each as a share of the first.
 *
 * Widths are relative to the top of the funnel, not to each other, so a stage
 * that keeps most of the previous one looks like it — which is the question
 * anyone opens a funnel to answer.
 */
export function Funnel({ stages, emptyMessage }: FunnelProps) {
  const top = stages[0]?.count ?? 0
  if (stages.length === 0 || top === 0) return <p className="muted">{emptyMessage}</p>
  return (
    <ol className="funnel">
      {stages.map((stage, i) => {
        const share = stage.count / top
        const previous = stages[i - 1]?.count
        return (
          <li className="funnel__row" key={stage.label}>
            <div className="funnel__head">
              <span>{stage.label}</span>
              <span className="num">
                {stage.count}
                {previous !== undefined && previous > 0 ? (
                  <span className="funnel__drop muted">
                    {` ${Math.round((stage.count / previous) * 100)}%`}
                  </span>
                ) : null}
              </span>
            </div>
            <div className="funnel__track">
              <div className="funnel__fill" style={{ inlineSize: `${share * 100}%` }} />
            </div>
          </li>
        )
      })}
    </ol>
  )
}

// ── Delta ───────────────────────────────────────────────────────────

export interface DeltaProps {
  current: number
  previous: number | null
  /** More is worse for expiries and cancellations. */
  invert?: boolean
}

/**
 * Change against the previous period.
 *
 * Renders nothing when the previous period was zero: "+∞%" is not a fact
 * anyone can act on, and 0 → 5 is better said as "5".
 */
export function Delta({ current, previous, invert = false }: DeltaProps) {
  if (previous === null || previous === 0) return null
  const change = (current - previous) / previous
  const better = invert ? change < 0 : change > 0
  const tone = Math.abs(change) < 0.005 ? "flat" : better ? "up" : "down"
  const sign = change > 0 ? "+" : ""
  return (
    <span className={cn("delta", `delta--${tone}`)}>
      <span aria-hidden="true">{tone === "flat" ? "→" : better ? "↑" : "↓"}</span>
      <span className="num">{`${sign}${Math.round(change * 100)}%`}</span>
    </span>
  )
}
