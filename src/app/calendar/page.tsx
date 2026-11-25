import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { monthGrid, parseMonth, type CalendarDay } from "@/features/calendar/calendar-day";
import { OutfitCalendar } from "@/features/calendar/components/outfit-calendar";
import { createPostgresOutfitCalendarRepository } from "@/features/calendar/repositories/postgres-outfit-calendar-repository";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

export const metadata: Metadata = {
  title: "Calendar — Ordrobe",
  description: "What you wore each day, and what you plan to wear.",
};

interface CalendarProps {
  readonly searchParams: Promise<{ readonly month?: string | string[] }>;
}

// /calendar?month=YYYY-MM (ADR 0043). Without a month, the current one (the server's; the page
// marks the member's own today in the browser).
async function CurrentCalendar({ searchParams }: CalendarProps) {
  const params = await searchParams;
  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;

  // The current month depends on when the page is asked for.
  await connection();
  const now = new Date();
  const month = parseMonth(Array.isArray(params.month) ? params.month[0] : params.month)
    ?? `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const grid = monthGrid(month);

  let days: readonly CalendarDay[] = [];
  if (wardrobe.kind === "member") {
    const session = await getPersonalWorkspaceSession();
    if (session.kind === "authenticated") {
      days = await createPostgresOutfitCalendarRepository(runPostgresTransaction, session.context)
        .listBetween(grid[0], grid[grid.length - 1]);
    }
  }

  return (
    <OutfitCalendar
      key={month}
      month={month}
      grid={grid}
      days={days}
      member={wardrobe.kind === "member"}
      // Archived pieces too, so the days they were worn still show them (owner, 2026-11-26).
      garments={[
        ...wardrobe.garments.map((garment) => ({ id: garment.id, name: garment.name, imageUrl: garment.imageUrl })),
        ...(wardrobe.kind === "member" ? wardrobe.archived : []).map((garment) => ({ id: garment.id, name: garment.name, imageUrl: garment.imageUrl, archived: true })),
      ]}
      looks={wardrobe.outfits.map((look) => ({ id: look.id, name: look.name, garmentIds: look.garmentIds }))}
    />
  );
}

export default function CalendarRoute({ searchParams }: CalendarProps) {
  return (
    <Suspense fallback={null}>
      <CurrentCalendar searchParams={searchParams} />
    </Suspense>
  );
}
