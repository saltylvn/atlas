import { cookies } from "next/headers";
import { getContext } from "@/lib/context";
import { longDate } from "@/lib/domain/dates";
import { HOURS_COOKIE, windowHours } from "@/lib/domain/dayCalendar";
import { calendarFor, nowMinutes } from "@/lib/scheduling";
import { DayCalendar } from "@/components/DayCalendar";

export const metadata = { title: "Calendar" };

/**
 * Today's calendar on an hour grid (the Daily Desk's Calendar tab, 29 Nov 2026; it was Today's
 * ?view=calendar). Loads only the calendar, so it is quick to refresh on an iPad left standing.
 */
export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ hours?: string | string[] }> }) {
  const ctx = await getContext();
  const sp = await searchParams;
  const calendar = await calendarFor(ctx, ctx.today, ctx.today);
  return <DayCalendar calendar={calendar} day={ctx.today} dateLabel={longDate(ctx.today)} timeZone={ctx.settings.timezone} nowMin={nowMinutes(ctx)} hours={windowHours(sp.hours ?? (await cookies()).get(HOURS_COOKIE)?.value)} />;
}
