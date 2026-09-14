import { Calendar, X } from "lucide-react"
import { useState } from "react"
import { type ClassNames, DayPicker } from "react-day-picker"
import { copy } from "@/copy"
import { formatDate } from "@/lib/format"
import { Button } from "./button"
import { cn } from "./cn"
import { useFieldControl } from "./field"
import { Input } from "./input"
import { Popover, PopoverContent, PopoverTrigger } from "./popover"

/* Values travel as the strings the native inputs used ("YYYY-MM-DD" and
   "YYYY-MM-DDTHH:mm", local time), so screens and payloads are unchanged. */

const CALENDAR_CLASSES: Partial<ClassNames> = {
  root: "cal",
  months: "cal__months",
  month: "cal__month",
  month_caption: "cal__caption",
  caption_label: "cal__label",
  nav: "cal__nav",
  button_previous: "cal__nav-btn",
  button_next: "cal__nav-btn",
  chevron: "cal__chevron",
  month_grid: "cal__grid",
  weekdays: "cal__weekdays",
  weekday: "cal__weekday",
  week: "cal__week",
  day: "cal__day",
  day_button: "cal__day-btn",
  selected: "cal__day--selected",
  today: "cal__day--today",
  outside: "cal__day--outside",
  disabled: "cal__day--disabled",
  hidden: "cal__day--hidden",
}

const pad = (n: number) => String(n).padStart(2, "0")

/** "YYYY-MM-DD…" → local Date (never through UTC, so the day never shifts). */
export const parseDateString = (value: string): Date | undefined => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return undefined
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

export const toDateString = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

interface TriggerProps {
  id?: string
  disabled?: boolean
  className?: string
  "aria-label"?: string
}

function DateTrigger({
  label,
  empty,
  id,
  disabled,
  className,
  "aria-label": ariaLabel,
}: TriggerProps & { label: string; empty: boolean }) {
  const control = useFieldControl()
  return (
    <PopoverTrigger asChild>
      <button
        type="button"
        {...control}
        id={id ?? control.id}
        aria-label={ariaLabel}
        disabled={disabled}
        data-placeholder={empty || undefined}
        className={cn("input", "date-trigger", className)}
      >
        <Calendar aria-hidden="true" />
        <span className="date-trigger__value">{label}</span>
      </button>
    </PopoverTrigger>
  )
}

function CalendarFooter({
  hasValue,
  onToday,
  onClear,
}: {
  hasValue: boolean
  onToday: () => void
  onClear: () => void
}) {
  return (
    <div className="date-popover__foot">
      <Button variant="ghost" size="sm" onClick={onToday}>
        {copy.common.today}
      </Button>
      {hasValue ? (
        <Button variant="ghost" size="sm" onClick={onClear}>
          <X />
          {copy.common.clear}
        </Button>
      ) : null}
    </div>
  )
}

export interface DatePickerProps extends TriggerProps {
  /** "YYYY-MM-DD" or "" for none. */
  value: string
  onChange: (value: string) => void
  placeholder?: string
}

/** Calendar popover for a single day. */
export function DatePicker({
  value,
  onChange,
  placeholder = copy.common.pickDate,
  ...trigger
}: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const selected = parseDateString(value)
  const pick = (next: string) => {
    onChange(next)
    setOpen(false)
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <DateTrigger
        {...trigger}
        empty={!selected}
        label={selected ? formatDate(value) : placeholder}
      />
      <PopoverContent className="date-popover">
        <DayPicker
          mode="single"
          selected={selected}
          defaultMonth={selected}
          onSelect={(day) => pick(day ? toDateString(day) : "")}
          classNames={CALENDAR_CLASSES}
          weekStartsOn={1}
          showOutsideDays
        />
        <CalendarFooter
          hasValue={Boolean(selected)}
          onToday={() => pick(toDateString(new Date()))}
          onClear={() => pick("")}
        />
      </PopoverContent>
    </Popover>
  )
}

export interface DateTimePickerProps extends TriggerProps {
  /** "YYYY-MM-DDTHH:mm" (local) or "" for none. */
  value: string
  onChange: (value: string) => void
  placeholder?: string
}

/** Calendar popover plus a time field — for schedules like pre-order windows. */
export function DateTimePicker({
  value,
  onChange,
  placeholder = copy.common.pickDateTime,
  ...trigger
}: DateTimePickerProps) {
  const [open, setOpen] = useState(false)
  const selected = parseDateString(value)
  const time = value.slice(11, 16) || "00:00"
  const label = selected ? `${formatDate(value.slice(0, 10))} · ${time}` : placeholder
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <DateTrigger {...trigger} empty={!selected} label={label} />
      <PopoverContent className="date-popover">
        <DayPicker
          mode="single"
          selected={selected}
          defaultMonth={selected}
          onSelect={(day) => onChange(day ? `${toDateString(day)}T${time}` : "")}
          classNames={CALENDAR_CLASSES}
          weekStartsOn={1}
          showOutsideDays
        />
        <div className="date-popover__time">
          <span className="field__label">{copy.common.time}</span>
          <Input
            type="time"
            size="sm"
            mono
            aria-label={copy.common.time}
            disabled={!selected}
            value={time}
            onChange={(e) => {
              if (selected) onChange(`${toDateString(selected)}T${e.target.value || "00:00"}`)
            }}
          />
        </div>
        <CalendarFooter
          hasValue={Boolean(selected)}
          onToday={() => onChange(`${toDateString(new Date())}T${time}`)}
          onClear={() => {
            onChange("")
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
