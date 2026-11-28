// The company that runs SpendPilot. This is the one place its legal details
// are written: the privacy notice, the terms and the contact links all read
// them from here.
//
// FILL EVERY FIELD BELOW. While a required one is empty, the privacy and terms
// pages are drafts: they show a notice, stay out of search engines, are not
// linked from the site, and in production they answer "not found".

export interface Company {
  /** Registered name, e.g. "Rossi Software S.r.l." */
  legalName: string;
  /** VAT number (partita IVA), e.g. "IT01234567890". */
  vatNumber: string;
  /** Registered office, on one line: street, postcode, town, province. */
  address: string;
  /** Where customers write for anything. Also where Ultra requests go, unless NEXT_PUBLIC_SALES_EMAIL is set. */
  email: string;
  /** Where privacy requests go. May be the same as `email`. */
  privacyEmail: string;
  /** Certified mail (PEC). Optional. */
  pec: string;
  /** Town of the court that hears disputes, e.g. "Milano". */
  court: string;
  /** Days after a workspace is closed within which its data is deleted, e.g. "90". Must match what is really done. */
  deletionDays: string;
  /** Day the privacy notice and the terms were last revised, as YYYY-MM-DD. */
  revised: string;
}

export const COMPANY: Company = {
  legalName: "",
  vatNumber: "",
  address: "",
  email: "",
  privacyEmail: "",
  pec: "",
  court: "",
  deletionDays: "",
  revised: "",
};

/** Everything except the PEC is needed before the legal pages can go public. */
const REQUIRED = ["legalName", "vatNumber", "address", "email", "privacyEmail", "court", "deletionDays", "revised"] as const satisfies readonly (keyof Company)[];

/** The required fields still empty, by name. */
export function missingCompanyFields(company: Company = COMPANY): string[] {
  return REQUIRED.filter((key) => !company[key].trim());
}

export function companyReady(company: Company = COMPANY): boolean {
  return missingCompanyFields(company).length === 0 && !Number.isNaN(Date.parse(company.revised));
}

/** Legal pages are shown as drafts while developing, and hidden in production until the details are complete. */
export function legalPagesVisible(company: Company = COMPANY): boolean {
  return companyReady(company) || process.env.NODE_ENV !== "production";
}
