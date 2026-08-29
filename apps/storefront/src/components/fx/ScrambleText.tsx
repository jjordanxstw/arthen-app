"use client"

import { type ScrambleTrigger, useScramble } from "./useScramble"

/**
 * Text that resolves out of noise (see useScramble for the rules). Renders
 * the real text on the server and under prefers-reduced-motion.
 */
export function ScrambleText({
  text,
  trigger = "mount",
}: {
  text: string
  trigger?: ScrambleTrigger
}) {
  const ref = useScramble<HTMLSpanElement>(text, trigger)
  return <span ref={ref}>{text}</span>
}
