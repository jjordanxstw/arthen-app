/**
 * The shop's voice, applied to the one piece of it a stylesheet cannot reach.
 *
 * Every label on the site is set lower case — the wordmark, the rooms, the
 * buttons, the policy strip — but a browser tab is drawn by the browser from
 * the string in `<title>`, so `text-transform` has nothing to take hold of.
 * The case has to be in the text itself, which is what this is for.
 *
 * Words only. An order number is a code a customer reads back to us, and
 * `PO-260917-0001` is not `po-260917-0001` — those pages compose their title
 * so the number stays as it is issued.
 */
export const brandCase = (words: string): string => words.toLocaleLowerCase("en-GB")
