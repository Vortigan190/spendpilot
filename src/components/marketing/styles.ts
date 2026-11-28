// Class lists shared by the public pages (landing, pricing, security).

/** Page width and side gutters. */
export const wrap = "mx-auto w-full max-w-[77.5rem] px-5 md:px-10";

/** A square button with a hairline in the heavy rule. The caller adds its fill. */
export const btn =
  "inline-flex min-h-[3.125rem] items-center justify-center gap-2 border border-rule px-6 text-center text-[0.96875rem] font-semibold outline-none transition-opacity hover:opacity-[0.88] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-rule";
export const btnSolid = "bg-primary text-primary-foreground";
export const btnPlain = "bg-card text-foreground";
/** The lower button used in the header and inside tables. */
export const btnSmall = "min-h-11 px-5";

/** The small spaced capitals above a title or under a figure. */
export const label = "eyebrow text-[0.78125rem] text-muted-foreground";

/** A section title in the serif. */
export const title = "display text-[clamp(2rem,3.6vw,2.875rem)]";

/** Cells of the public tables. */
export const th = "border-b border-line px-3 py-3 sm:px-4 text-left text-[0.78125rem] font-medium tracking-[0.1em] text-muted-foreground uppercase";
export const td = "border-b border-line px-3 py-3 sm:px-4 text-left text-[0.9375rem]";
