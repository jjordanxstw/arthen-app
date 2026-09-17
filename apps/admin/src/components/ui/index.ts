/**
 * The admin component kit. Every interactive primitive here wraps a Radix UI
 * component (dialogs, menus, selects, switches, tabs, tooltips, toasts,
 * progress) or TanStack Table; the rest are thin styled elements. Screens
 * import from this barrel only — never from `radix-ui` directly — so the
 * whole app shares one look and one accessibility contract.
 */
export { ConfirmButton, type ConfirmButtonProps, ConfirmDialog } from "./alert-dialog"
export { Avatar } from "./avatar"
export { Badge, type BadgeProps, type BadgeTone } from "./badge"
export { Button, type ButtonProps, type ButtonSize, type ButtonVariant } from "./button"
export { Card, CardContent, CardFooter, CardHeader, type CardProps } from "./card"
export {
  BarList,
  type BarListProps,
  type BarListRow,
  Delta,
  Funnel,
  type FunnelStage,
  type SeriesSpec,
  Sparkline,
  TimeChart,
} from "./chart"
export { Checkbox, type CheckboxProps } from "./checkbox"
export { cn } from "./cn"
export {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command"
export {
  DatePicker,
  type DatePickerProps,
  DateTimePicker,
  type DateTimePickerProps,
  parseDateString,
  toDateString,
} from "./date-picker"
export {
  Dialog,
  DialogClose,
  DialogContent,
  type DialogContentProps,
  type DialogSize,
  DialogTrigger,
  SheetContent,
  type SheetContentProps,
} from "./dialog"
export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  type DropdownMenuItemProps,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  RowActions,
} from "./dropdown-menu"
export { EmptyState } from "./empty-state"
export { Field, type FieldProps, useFieldControl } from "./field"
export { ButtonRow, Form, FormError, FormRow, FormSection } from "./form"
export { Input, type InputProps, Textarea, type TextareaProps } from "./input"
export { Kbd } from "./kbd"
export { PageHeader } from "./page-header"
export { Pagination } from "./pagination"
export { Popover, PopoverContent, PopoverTrigger } from "./popover"
export { MeterRow, Progress, type ProgressProps } from "./progress"
export { LoadError, QueryView } from "./query-state"
export { Select, type SelectOption, type SelectProps } from "./select"
export { Separator } from "./separator"
export { ListSkeleton, Skeleton, type SkeletonProps, SkeletonText } from "./skeleton"
export { SortableList } from "./sortable-list"
export { StatCard } from "./stat"
export { Switch, type SwitchProps } from "./switch"
export {
  type ColumnMeta,
  DataTable,
  type DataTableProps,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
  TableSkeleton,
} from "./table"
export { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs"
export { type Theme, ThemeProvider, useTheme } from "./theme"
export { Toaster, type ToastMessage, type ToastTone, toast } from "./toast"
export { Tooltip, TooltipProvider } from "./tooltip"
