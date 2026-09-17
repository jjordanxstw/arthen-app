import { describe, expect, it } from "vitest"
import { parseInlineBold, toggleBold } from "../src/rich-text"

describe("parseInlineBold", () => {
  it("returns one plain run for text with no markers", () => {
    expect(parseInlineBold("production is progressing well")).toEqual([
      { text: "production is progressing well", bold: false },
    ])
  })

  it("splits each bold run out of the sentence around it", () => {
    expect(parseInlineBold("The **Paint T-Shirt** ships **tomorrow**.")).toEqual([
      { text: "The ", bold: false },
      { text: "Paint T-Shirt", bold: true },
      { text: " ships ", bold: false },
      { text: "tomorrow", bold: true },
      { text: ".", bold: false },
    ])
  })

  it("leaves an unclosed marker as literal text", () => {
    expect(parseInlineBold("**not closed")).toEqual([{ text: "**not closed", bold: false }])
  })

  it("keeps line breaks, so a multi-line update stays multi-line", () => {
    expect(parseInlineBold("one\n**two**")).toEqual([
      { text: "one\n", bold: false },
      { text: "two", bold: true },
    ])
  })

  it("never emits markup for text that looks like it", () => {
    const segments = parseInlineBold("<script>alert(1)</script> **b**")
    expect(segments[0]).toEqual({ text: "<script>alert(1)</script> ", bold: false })
    expect(segments[1]).toEqual({ text: "b", bold: true })
  })

  it("has nothing to render for an empty body", () => {
    expect(parseInlineBold("")).toEqual([])
  })
})

describe("toggleBold", () => {
  const at = (value: string, needle: string) => {
    const start = value.indexOf(needle)
    return [start, start + needle.length] as const
  }

  it("wraps the selection and keeps it selected", () => {
    const value = "ships tomorrow"
    const [start, end] = at(value, "tomorrow")
    expect(toggleBold(value, start, end)).toEqual({
      value: "ships **tomorrow**",
      selectionStart: start + 2,
      selectionEnd: end + 2,
    })
  })

  it("unwraps when the markers are inside the selection", () => {
    const value = "ships **tomorrow**"
    const [start, end] = at(value, "**tomorrow**")
    expect(toggleBold(value, start, end)).toEqual({
      value: "ships tomorrow",
      selectionStart: start,
      selectionEnd: start + "tomorrow".length,
    })
  })

  it("unwraps when the markers hug the selection — a double-clicked bold word", () => {
    const value = "ships **tomorrow** ok"
    const [start, end] = at(value, "tomorrow")
    expect(toggleBold(value, start, end)).toEqual({
      value: "ships tomorrow ok",
      selectionStart: start - 2,
      selectionEnd: start - 2 + "tomorrow".length,
    })
  })

  it("twice over the same words is a no-op", () => {
    const value = "ships tomorrow"
    const [start, end] = at(value, "tomorrow")
    const once = toggleBold(value, start, end)
    expect(toggleBold(once.value, once.selectionStart, once.selectionEnd).value).toBe(value)
  })

  it("does nothing with an empty selection", () => {
    expect(toggleBold("ships", 3, 3)).toEqual({
      value: "ships",
      selectionStart: 3,
      selectionEnd: 3,
    })
  })
})
