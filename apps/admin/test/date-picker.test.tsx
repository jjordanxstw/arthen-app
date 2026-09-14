import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { DatePicker, DateTimePicker, Field, parseDateString, toDateString } from "@/components/ui"
import { copy } from "@/copy"

describe("date strings", () => {
  it("round-trip through local dates without shifting the day", () => {
    const date = parseDateString("2026-10-27")
    expect(date?.getFullYear()).toBe(2026)
    expect(date?.getMonth()).toBe(9)
    expect(date?.getDate()).toBe(27)
    expect(date && toDateString(date)).toBe("2026-10-27")
    expect(parseDateString("2026-10-27T09:30")?.getDate()).toBe(27)
    expect(parseDateString("")).toBeUndefined()
    expect(parseDateString("nope")).toBeUndefined()
  })
})

describe("DatePicker", () => {
  it("shows a placeholder, opens a calendar and reports the picked day", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <Field label="Release date">
        <DatePicker value="" onChange={onChange} />
      </Field>,
    )
    const trigger = screen.getByRole("button", { name: /release date/i })
    expect(trigger).toHaveTextContent(copy.common.pickDate)
    await user.click(trigger)
    expect(screen.getByRole("grid")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: copy.common.today }))
    expect(onChange).toHaveBeenCalledWith(toDateString(new Date()))
  })

  it("renders the chosen day and can clear it", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<DatePicker value="2026-10-27" onChange={onChange} aria-label="Ship date" />)
    const trigger = screen.getByRole("button", { name: "Ship date" })
    expect(trigger).toHaveTextContent("27 Oct 2026")
    await user.click(trigger)
    await user.click(screen.getByRole("button", { name: copy.common.clear }))
    expect(onChange).toHaveBeenCalledWith("")
  })
})

describe("DateTimePicker", () => {
  it("keeps the time when the day changes and the day when the time changes", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<DateTimePicker value="2026-10-27T09:30" onChange={onChange} aria-label="Opens" />)
    const trigger = screen.getByRole("button", { name: "Opens" })
    expect(trigger).toHaveTextContent("09:30")
    await user.click(trigger)
    await user.click(screen.getByRole("button", { name: copy.common.today }))
    expect(onChange).toHaveBeenLastCalledWith(`${toDateString(new Date())}T09:30`)
    // A time input only accepts complete values, so set it in one change.
    fireEvent.change(screen.getByLabelText(copy.common.time), { target: { value: "18:45" } })
    expect(onChange).toHaveBeenLastCalledWith("2026-10-27T18:45")
  })
})
