import {
  type CellContext,
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table"
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react"
import { type HTMLAttributes, type ReactNode, useMemo, useRef, useState } from "react"
import { copy } from "@/copy"
import { Checkbox } from "./checkbox"
import { cn } from "./cn"
import { Skeleton } from "./skeleton"

// ── Primitives ──────────────────────────────────────────────────────

export function TableContainer({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("table-wrap", className)} {...rest} />
}

export function Table({ className, ...rest }: HTMLAttributes<HTMLTableElement>) {
  return <table className={cn("table", className)} {...rest} />
}

export const TableHeader = (props: HTMLAttributes<HTMLTableSectionElement>) => <thead {...props} />
export const TableBody = (props: HTMLAttributes<HTMLTableSectionElement>) => <tbody {...props} />
export const TableRow = (props: HTMLAttributes<HTMLTableRowElement>) => <tr {...props} />

export interface TableCellProps extends HTMLAttributes<HTMLTableCellElement> {
  /** Right-aligned tabular numerals. */
  numeric?: boolean
  colSpan?: number
}

export function TableHead({ numeric, className, ...rest }: TableCellProps) {
  return <th scope="col" className={cn(numeric && "num", className)} {...rest} />
}

export function TableCell({ numeric, className, ...rest }: TableCellProps) {
  return <td className={cn(numeric && "num", className)} {...rest} />
}

export function TableEmpty({ colSpan, children }: { colSpan: number; children?: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="table__empty">
        {children ?? copy.common.emptyTable}
      </td>
    </tr>
  )
}

/** Dimension-matched placeholder rows while a list query is pending. */
export function TableSkeleton({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="table-wrap" aria-busy="true">
      <table className="table">
        <tbody>
          {Array.from({ length: rows }, (_, row) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: decorative rows
            <tr key={row}>
              {Array.from({ length: columns }, (_, col) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: decorative cells
                <td key={col}>
                  <Skeleton height="0.875rem" width={col === 0 ? "70%" : "50%"} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ── DataTable (TanStack Table) ──────────────────────────────────────

const CONTROL_SELECTOR =
  "a, button, input, select, textarea, label, [role='menuitem'], [role='menu']"
const startsOnControl = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest(CONTROL_SELECTOR) !== null

export interface ColumnMeta {
  numeric?: boolean
  /** Extra class on both header and cells (e.g. `mono`, `shrink`). */
  className?: string
}

export interface DataTableProps<T> {
  columns: ColumnDef<T, unknown>[]
  data: T[]
  getRowId?: (row: T) => string
  /** Makes rows clickable and keyboard-activatable. */
  onRowClick?: (row: T) => void
  /** Data attributes per row (e.g. `{ "data-dirty": true }`) for state styling. */
  rowAttributes?: (row: T) => Record<string, string | boolean | undefined>
  emptyMessage?: ReactNode
  /** Column-header sorting (client side). */
  sortable?: boolean
  dense?: boolean
  className?: string
  /**
   * Row selection. Pass the selected ids and a setter and a checkbox column
   * appears first; the header box selects everything on the page. Ids come
   * from `getRowId`, so pass that too.
   */
  selected?: ReadonlySet<string>
  onSelectedChange?: (next: Set<string>) => void
  selectLabel?: string
}

interface SelectionLive<T> {
  selected?: ReadonlySet<string>
  onSelectedChange?: (next: Set<string>) => void
  data: T[]
  getRowId?: (row: T) => string
  selectLabel: string
}

function buildSelectColumn<T>(live: { current: SelectionLive<T> }): ColumnDef<T, unknown> {
  const SelectAll = () => {
    const { selected, onSelectedChange, data, getRowId, selectLabel } = live.current
    if (!selected || !onSelectedChange || !getRowId) return null
    const ids = data.map((row) => getRowId(row))
    const allOn = ids.length > 0 && ids.every((id) => selected.has(id))
    return (
      <Checkbox
        aria-label={selectLabel}
        checked={allOn}
        onCheckedChange={(on) => {
          const next = new Set(selected)
          for (const id of ids) on ? next.add(id) : next.delete(id)
          onSelectedChange(next)
        }}
      />
    )
  }
  const SelectRow = ({ row }: CellContext<T, unknown>) => {
    const { selected, onSelectedChange, getRowId, selectLabel } = live.current
    if (!selected || !onSelectedChange || !getRowId) return null
    const id = getRowId(row.original)
    return (
      <Checkbox
        aria-label={selectLabel}
        checked={selected.has(id)}
        onCheckedChange={(on) => {
          const next = new Set(selected)
          on ? next.add(id) : next.delete(id)
          onSelectedChange(next)
        }}
      />
    )
  }
  return {
    id: "__select",
    header: SelectAll,
    cell: SelectRow,
    meta: { className: "shrink table__select" },
  }
}

/** Declarative table: columns, data, optional sorting and row activation. */
export function DataTable<T>({
  columns,
  data,
  getRowId,
  onRowClick,
  rowAttributes,
  emptyMessage,
  sortable = false,
  dense = false,
  className,
  selected,
  onSelectedChange,
  selectLabel = "Select",
}: DataTableProps<T>) {
  const selectable = Boolean(selected && onSelectedChange && getRowId)
  // The checkbox column is built once per mount and reads the live props
  // through a ref. Rebuilding it on every render would hand TanStack new
  // component types, and React would remount every checkbox — dropping
  // focus for anyone selecting rows with the keyboard.
  const latest = useRef({ selected, onSelectedChange, data, getRowId, selectLabel })
  latest.current = { selected, onSelectedChange, data, getRowId, selectLabel }
  const [selectColumn] = useState(() => buildSelectColumn<T>(latest))
  const allColumns = useMemo<ColumnDef<T, unknown>[]>(
    () => (selectable ? [selectColumn, ...columns] : columns),
    [selectable, selectColumn, columns],
  )
  const [sorting, setSorting] = useState<SortingState>([])
  const table = useReactTable({
    data,
    columns: allColumns,
    getRowId,
    state: { sorting },
    onSortingChange: setSorting,
    enableSorting: sortable,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })
  const meta = (id: string): ColumnMeta =>
    (table.getColumn(id)?.columnDef.meta as ColumnMeta | undefined) ?? {}

  return (
    <TableContainer className={className}>
      <Table className={cn(dense && "table--dense", onRowClick && "table--interactive")}>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => {
                const { numeric, className: extra } = meta(header.column.id)
                const canSort = header.column.getCanSort()
                const sorted = header.column.getIsSorted()
                return (
                  <TableHead
                    key={header.id}
                    numeric={numeric}
                    className={extra}
                    aria-sort={
                      !canSort
                        ? undefined
                        : sorted === "asc"
                          ? "ascending"
                          : sorted === "desc"
                            ? "descending"
                            : "none"
                    }
                  >
                    {canSort ? (
                      <button
                        type="button"
                        className="table__sort"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {sorted === "asc" ? (
                          <ArrowUp />
                        ) : sorted === "desc" ? (
                          <ArrowDown />
                        ) : (
                          <ChevronsUpDown className="table__sort-idle" />
                        )}
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </TableHead>
                )
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.length === 0 ? (
            <TableEmpty colSpan={allColumns.length}>{emptyMessage}</TableEmpty>
          ) : (
            table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={
                  onRowClick
                    ? (event) => {
                        // Controls inside the row (menus, switches, links) own
                        // their clicks — React bubbles them through portals too.
                        if (startsOnControl(event.target)) return
                        onRowClick(row.original)
                      }
                    : undefined
                }
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.key === "Enter" && event.target === event.currentTarget) {
                          onRowClick(row.original)
                        }
                      }
                    : undefined
                }
                {...rowAttributes?.(row.original)}
              >
                {row.getVisibleCells().map((cell) => {
                  const { numeric, className: extra } = meta(cell.column.id)
                  return (
                    <TableCell key={cell.id} numeric={numeric} className={extra}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableContainer>
  )
}
