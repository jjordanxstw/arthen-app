import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import {
  Button,
  Checkbox,
  ConfirmDialog,
  DataTable,
  Field,
  Input,
  Pagination,
  Progress,
  QueryView,
  Switch,
  Textarea,
  ThemeProvider,
  Toaster,
  toast,
  useTheme,
} from "@/components/ui"
import { copy } from "@/copy"

describe("Button", () => {
  it("defaults to type=button and shows a busy state while loading", () => {
    render(<Button loading>Save</Button>)
    const button = screen.getByRole("button", { name: /save/i })
    expect(button).toHaveAttribute("type", "button")
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute("aria-busy", "true")
  })

  it("renders the child element with button styling when asChild", () => {
    render(
      <Button asChild variant="secondary" size="sm">
        <a href="/products">Products</a>
      </Button>,
    )
    const link = screen.getByRole("link", { name: "Products" })
    expect(link).toHaveClass("btn", "btn--secondary", "btn--sm")
    expect(screen.queryByRole("button")).toBeNull()
  })
})

describe("Field", () => {
  it("wires the label, hint and invalid state onto the control", () => {
    const { rerender } = render(
      <Field label="Name" hint="Shown on the storefront" required>
        <Input value="" onChange={() => {}} />
      </Field>,
    )
    const input = screen.getByLabelText(/name/i)
    expect(input).toHaveAccessibleDescription("Shown on the storefront")
    expect(input).not.toHaveAttribute("aria-invalid")

    rerender(
      <Field label="Name" error="Required">
        <Textarea value="" onChange={() => {}} />
      </Field>,
    )
    const textarea = screen.getByLabelText(/name/i)
    expect(textarea).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("alert")).toHaveTextContent("Required")
    expect(textarea).toHaveAccessibleDescription("Required")
  })
})

describe("Checkbox and Switch", () => {
  it("report boolean changes and expose their labels", async () => {
    const user = userEvent.setup()
    const onCheckbox = vi.fn()
    const onSwitch = vi.fn()
    render(
      <>
        <Checkbox label="Featured" checked={false} onCheckedChange={onCheckbox} />
        <Switch label="Published" checked onCheckedChange={onSwitch} />
      </>,
    )
    await user.click(screen.getByRole("checkbox", { name: "Featured" }))
    expect(onCheckbox).toHaveBeenCalledWith(true)
    await user.click(screen.getByRole("switch", { name: "Published" }))
    expect(onSwitch).toHaveBeenCalledWith(false)
  })
})

describe("ConfirmDialog", () => {
  it("runs the action and closes on success, stays open on failure", async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    const onConfirm = vi.fn().mockResolvedValue(undefined)
    const { rerender } = render(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        title="Delete permanently?"
        description="Gone for good."
        onConfirm={onConfirm}
      />,
    )
    const dialog = screen.getByRole("alertdialog", { name: "Delete permanently?" })
    await user.click(within(dialog).getByRole("button", { name: copy.common.confirm }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(false)

    onOpenChange.mockClear()
    const failing = vi.fn().mockRejectedValue(new Error("nope"))
    rerender(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        title="Delete permanently?"
        description="Gone for good."
        onConfirm={failing}
      />,
    )
    await user.click(screen.getByRole("button", { name: copy.common.confirm }))
    expect(failing).toHaveBeenCalledTimes(1)
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()
  })
})

interface Row {
  id: string
  name: string
  qty: number
}
const COLUMNS: ColumnDef<Row, unknown>[] = [
  { id: "name", header: "Name", accessorKey: "name" },
  { id: "qty", header: "Qty", accessorKey: "qty", meta: { numeric: true } },
]
const ROWS: Row[] = [
  { id: "b", name: "Beta", qty: 2 },
  { id: "a", name: "Alpha", qty: 9 },
]

describe("DataTable", () => {
  it("renders rows, numeric alignment, and the empty message", () => {
    const { rerender } = render(<DataTable columns={COLUMNS} data={ROWS} getRowId={(r) => r.id} />)
    expect(screen.getAllByRole("row")).toHaveLength(3)
    expect(screen.getByRole("cell", { name: "9" })).toHaveClass("num")
    rerender(<DataTable columns={COLUMNS} data={[]} emptyMessage="Nothing" />)
    expect(screen.getByRole("cell", { name: "Nothing" })).toBeInTheDocument()
  })

  it("sorts by a column header and activates rows from the keyboard", async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    render(
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        getRowId={(r) => r.id}
        sortable
        onRowClick={onRowClick}
      />,
    )
    const firstBody = () => screen.getAllByRole("row")[1]
    expect(firstBody).not.toBeUndefined()
    expect(firstBody()).toHaveTextContent("Beta")
    await user.click(screen.getByRole("button", { name: "Name" }))
    expect(firstBody()).toHaveTextContent("Alpha")
    expect(screen.getByRole("columnheader", { name: /name/i })).toHaveAttribute(
      "aria-sort",
      "ascending",
    )
    const row = firstBody()
    if (!row) throw new Error("no rows rendered")
    row.focus()
    await user.keyboard("{Enter}")
    expect(onRowClick).toHaveBeenCalledWith(expect.objectContaining({ name: "Alpha" }))
  })
})

/** A DataTable that owns its selection, as a screen would. */
function Selectable() {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  return (
    <>
      <output data-testid="count">{selected.size}</output>
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        getRowId={(r) => r.id}
        selected={selected}
        onSelectedChange={setSelected}
        selectLabel="Select"
      />
    </>
  )
}

describe("DataTable row selection", () => {
  it("selects rows one by one and all at once", async () => {
    const user = userEvent.setup()
    render(<Selectable />)
    const boxes = () => screen.getAllByRole("checkbox", { name: "Select" })
    expect(boxes()).toHaveLength(3) // header + two rows
    await user.click(boxes()[1] as HTMLElement)
    expect(screen.getByTestId("count")).toHaveTextContent("1")
    await user.click(boxes()[0] as HTMLElement)
    expect(screen.getByTestId("count")).toHaveTextContent("2")
    expect(boxes()[0]).toBeChecked()
    await user.click(boxes()[0] as HTMLElement)
    expect(screen.getByTestId("count")).toHaveTextContent("0")
  })

  it("keeps the same checkbox element across re-renders, so focus survives", async () => {
    const user = userEvent.setup()
    render(<Selectable />)
    const rowBox = screen.getAllByRole("checkbox", { name: "Select" })[1] as HTMLElement
    rowBox.focus()
    await user.keyboard(" ")
    expect(screen.getByTestId("count")).toHaveTextContent("1")
    // A remount would swap the node and drop focus to <body>.
    expect(screen.getAllByRole("checkbox", { name: "Select" })[1]).toBe(rowBox)
    expect(document.activeElement).toBe(rowBox)
    await user.keyboard(" ")
    expect(screen.getByTestId("count")).toHaveTextContent("0")
  })
})

describe("DataTable row activation", () => {
  it("ignores clicks that start on a control inside the row", async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    const onButton = vi.fn()
    const columns: ColumnDef<Row, unknown>[] = [
      ...COLUMNS,
      {
        id: "actions",
        header: "",
        cell: () => (
          <button type="button" onClick={onButton}>
            Act
          </button>
        ),
      },
    ]
    render(
      <DataTable columns={columns} data={ROWS} getRowId={(r) => r.id} onRowClick={onRowClick} />,
    )
    await user.click(screen.getAllByRole("button", { name: "Act" })[0] as HTMLElement)
    expect(onButton).toHaveBeenCalledTimes(1)
    expect(onRowClick).not.toHaveBeenCalled()
    await user.click(screen.getByRole("cell", { name: "Beta" }))
    expect(onRowClick).toHaveBeenCalledWith(expect.objectContaining({ name: "Beta" }))
  })
})

describe("Pagination", () => {
  it("hides itself for one page and reports the visible range", async () => {
    const user = userEvent.setup()
    const onPage = vi.fn()
    const { container, rerender } = render(
      <Pagination page={1} pageSize={25} total={20} onPage={onPage} />,
    )
    expect(container).toBeEmptyDOMElement()
    rerender(<Pagination page={2} pageSize={25} total={60} onPage={onPage} />)
    expect(screen.getByText(copy.common.pageRange(26, 50, 60))).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: copy.common.next }))
    expect(onPage).toHaveBeenCalledWith(3)
    rerender(<Pagination page={3} pageSize={25} total={60} onPage={onPage} />)
    expect(screen.getByRole("button", { name: copy.common.next })).toBeDisabled()
  })
})

describe("Progress", () => {
  it("clamps values into the bar's range", () => {
    render(<Progress value={150} max={100} label="MOQ" />)
    const bar = screen.getByRole("progressbar", { name: "MOQ" })
    expect(bar).toHaveAttribute("aria-valuenow", "100")
    expect(bar.firstElementChild).toHaveStyle({ width: "100%" })
  })
})

function Probe({ mode }: { mode: "pending" | "error" | "ok" }) {
  const query = useQuery({
    queryKey: ["probe", mode],
    queryFn: async () => {
      if (mode === "pending") await new Promise(() => {})
      if (mode === "error") throw new Error("boom")
      return { value: 42 }
    },
    retry: false,
  })
  return (
    <QueryView query={query} skeleton={<span data-testid="skeleton" />}>
      {(data) => <span>value {data.value}</span>}
    </QueryView>
  )
}

describe("QueryView", () => {
  it("renders skeleton, error with retry, then data", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <Probe mode="pending" />
      </QueryClientProvider>,
    )
    expect(screen.getByTestId("skeleton")).toBeInTheDocument()

    rerender(
      <QueryClientProvider client={client}>
        <Probe mode="error" />
      </QueryClientProvider>,
    )
    expect(await screen.findByRole("alert")).toHaveTextContent(copy.common.loadError)
    expect(screen.getByRole("button", { name: copy.common.retry })).toBeInTheDocument()

    rerender(
      <QueryClientProvider client={client}>
        <Probe mode="ok" />
      </QueryClientProvider>,
    )
    expect(await screen.findByText("value 42")).toBeInTheDocument()
  })
})

describe("toast", () => {
  it("announces successes politely and errors assertively", async () => {
    render(<Toaster />)
    act(() => {
      toast("Saved")
      toast("Failed", "error")
    })
    expect(await screen.findByText("Saved")).toBeInTheDocument()
    expect(screen.getByText("Failed").closest(".toast")).toHaveClass("toast--error")
    expect(screen.getByRole("region", { name: copy.common.notifications })).toBeInTheDocument()
  })
})

function ThemeProbe() {
  const { theme, setTheme } = useTheme()
  return (
    <button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
      {theme}
    </button>
  )
}

describe("ThemeProvider", () => {
  it("toggles the document theme attribute and persists the choice", async () => {
    const user = userEvent.setup()
    localStorage.clear()
    document.documentElement.setAttribute("data-theme", "light")
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    )
    expect(document.documentElement).toHaveAttribute("data-theme", "light")
    await user.click(screen.getByRole("button", { name: "light" }))
    expect(document.documentElement).not.toHaveAttribute("data-theme")
    expect(localStorage.getItem("arthen-admin-theme")).toBe("dark")
  })
})
