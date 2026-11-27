import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CalendarView } from "@/components/calendar/calendar-view";
import { monthKey, todayKey } from "@/lib/calendar";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("calendar"))("title") };
}

export default function CalendarPage() {
  // The month and "today" come from here, so the server and the browser draw the same grid.
  const now = new Date();
  return <CalendarView initialMonth={monthKey(now)} today={todayKey(now)} />;
}
