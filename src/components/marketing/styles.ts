// Class lists shared by the public pages (landing, pricing, security).

/** Page width and side gutters. */
export const wrap = "mx-auto w-full max-w-[85rem] px-5 md:px-10";

/** The big pill button. The caller adds its fill, e.g. `inkButton`. */
export const bigButton =
  "press inline-flex min-h-[3.625rem] items-center justify-center gap-2 rounded-full px-7 text-center text-[1.0625rem] font-semibold outline-none [--line:#14091f] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ink";

/** Ink button with a white step under it: for coloured backgrounds. */
export const inkButton = "bg-ink text-white [--pop:#fff]";
/** White button with an ink step under it. */
export const whiteButton = "bg-white text-ink [--pop:#14091f]";

/** A small white label with a thick outline. */
export const chip =
  "inline-flex items-center gap-2 rounded-full border-[3px] border-ink bg-white px-4 py-2 text-[0.9375rem] leading-tight font-semibold text-ink";

/** A card on a public page: rounder than the app's, always outlined and shadowed in ink. */
export const popCard = "pop rounded-[1.75rem] shadow-[8px_8px_0_#14091f] [--line:#14091f] [--pop:#14091f]";

/** The same card standing still: for cards with controls inside, which should not move under the pointer. */
export const stillCard = "rounded-[1.75rem] border-[3px] border-ink shadow-[8px_8px_0_#14091f]";
