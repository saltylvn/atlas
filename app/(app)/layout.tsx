import Link from "next/link";
import { Suspense } from "react";
import { getContext } from "@/lib/context";
import { AppMark } from "@/components/AppMark";
import { DeskNav, DeskStripe, SideNav, TabBar } from "@/components/Nav";
import { Icon } from "@/components/Icon";
import { NavFeedback } from "@/components/client/NavFeedback";
import { QuickCapture } from "@/components/client/QuickCapture";
import { ServiceWorker } from "@/components/client/ServiceWorker";
import { addDays } from "@/lib/domain/dates";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getContext();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface px-3 py-5 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2.5 px-2">
          <span className="overflow-hidden rounded-[9px]">
            <AppMark size={30} />
          </span>
          <span className="h-display text-lg font-semibold">Atlas</span>
        </Link>
        <SideNav />
        {/* Your team lives under System (/team): no box here, so the navigation keeps the room. */}
      </aside>

      <div className="min-w-0">
        <header className="pt-safe sticky top-0 z-20 flex items-center justify-between border-b border-line bg-canvas/90 px-4 py-2.5 backdrop-blur md:hidden">
          <Link href="/" className="flex items-center gap-2">
            <span className="overflow-hidden rounded-[8px]">
              <AppMark size={26} />
            </span>
            <span className="h-display font-semibold">Atlas</span>
          </Link>
          <div className="flex items-center gap-1">
            <Link href="/team" aria-label="Your team" className="rounded-full p-3 text-ink-2 hover:text-brand">
              <Icon name="team" size={20} />
            </Link>
            <Link href="/settings" aria-label="Settings" className="rounded-full p-3 text-ink-2 hover:text-brand">
              <Icon name="settings" size={20} />
            </Link>
          </div>
        </header>

        {ctx.mode === "demo" && (
          <div className="border-b border-line bg-brand-soft px-4 py-2 text-center text-xs font-medium text-brand md:text-sm">
            Demo mode: fictional data held in memory. Nothing is saved or sent. Connect Supabase to go live.
          </div>
        )}
        {!ctx.settings.outboundEnabled && (
          <div className="banner-warn border-b border-line px-4 py-2 text-center text-xs font-medium">
            Kill switch on: drafts cannot be handed off and AI is paused. Turn it off in Settings.
          </div>
        )}

        <main className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-5 md:px-8 md:pb-12 md:pt-8">
          <DeskStripe />
          <DeskNav />
          {children}
        </main>
      </div>
      <TabBar />
      {/* A clicked tab or link shows as chosen at once, before its page loads. */}
      <Suspense fallback={null}>
        <NavFeedback />
      </Suspense>
      <QuickCapture today={ctx.today} tomorrow={addDays(ctx.today, 1)} />
      <ServiceWorker />
    </div>
  );
}
