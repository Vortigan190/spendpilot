// Class lists shared by the public pages (landing, pricing, security).

/** Page width and side gutters. */
export const wrap = "mx-auto w-full max-w-[77.5rem] px-5 md:px-10";

/** A pill button with an outline and a step under it. The caller adds its fill. */
export const btn =
  "press inline-flex min-h-[3.125rem] items-center justify-center gap-2 rounded-full px-6 text-center text-[0.96875rem] font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-rule";
export const btnSolid = "bg-primary text-primary-foreground";
export const btnPlain = "bg-card text-foreground";
/** The lower button used in the header and inside tables. */
export const btnSmall = "min-h-11 px-5";

/** The small mono capitals above a title or under a figure. */
export const label = "eyebrow text-muted-foreground";

/** A section title in the serif. */
export const title = "display text-[clamp(2.125rem,4vw,3.25rem)]";

/** Cells of the public tables. */
export const th = "border-b border-line px-3 py-3 text-left text-[0.78125rem] font-medium tracking-[0.1em] text-muted-foreground uppercase sm:px-4";
export const td = "border-b border-line px-3 py-3 text-left text-[0.9375rem] sm:px-4";
