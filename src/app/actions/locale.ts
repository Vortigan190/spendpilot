"use server";

import { cookies } from "next/headers";
import { isLocale, LOCALE_COOKIE } from "@/i18n/config";
import { getCurrentMember } from "@/server/auth/session";
import { db } from "@/server/lib/db";

const ONE_YEAR = 60 * 60 * 24 * 365;

/** Remembers the language the person picked. Read by src/i18n/request.ts. */
export async function setLocale(value: string) {
  if (!isLocale(value)) return;
  (await cookies()).set(LOCALE_COOKIE, value, {
    path: "/",
    maxAge: ONE_YEAR,
    sameSite: "lax",
    httpOnly: false, // no secret in it, and the client reads it to show the current choice
  });
  // Signed in: their emails follow the same choice, in every workspace they are in.
  const me = await getCurrentMember();
  if (me) await db.member.updateMany({ where: { clerkUserId: me.clerkUserId }, data: { locale: value } });
}
