import type { ReactNode } from "react";
import { aiConfigured, aiMissing, aiName } from "@/lib/ai/model";
import { gmailMissing, googleMissing } from "@/lib/connections/google";
import { getContext } from "@/lib/context";
import { localDate } from "@/lib/domain/dates";
import { READ_BUDGET } from "@/lib/domain/postingFacts";
import { env } from "@/lib/env";
import { firecrawlConfigured } from "@/lib/integrations/firecrawl";
import { FEEDS } from "@/lib/integrations/news";
import { pushConfigured, vapidPublicKey } from "@/lib/push";
import { DisconnectCalendar, DisconnectGmail, GmailAppPasswordForm, NotionPagesForm, PushPanel, TestModelButton } from "@/components/client/ConnectorsPanel";
import { Icon, type IconName } from "@/components/Icon";
import { PageHeader, Pill, timeAgo } from "@/components/ui";

export const metadata = { title: "Connectors" };

type Status = "connected" | "ready" | "setup" | "error";
const STATUS: Record<Status, { label: string; color: string }> = {
  connected: { label: "Connected", color: "var(--c-green)" },
  ready: { label: "Ready to connect", color: "var(--c-indigo)" },
  setup: { label: "Needs setup", color: "var(--c-grey)" },
  error: { label: "Attention", color: "var(--c-warn)" },
};

const CALENDAR_NOTES: Record<string, string> = {
  connected: "Google Calendar is connected. Today's calendar now shows your events in Google's colors.",
  declined: "Google sign-in was cancelled. Nothing was connected.",
  scope: "Calendar access was not granted. Tick both calendar boxes on Google's consent screen.",
  failed: "Connecting Google Calendar failed. Try again.",
  not_configured: "Google Calendar needs the same server settings as Gmail sign-in (listed on the card).",
  rate_limited: "Too many attempts. Wait a few minutes.",
  demo: "Connectors are available in live mode. Demo mode uses sample data.",
};

const GOOGLE_NOTES: Record<string, string> = {
  connected: "Gmail is connected. The first sync has run.",
  declined: "Google sign-in was cancelled. Nothing was connected.",
  scope: "Gmail access was not granted. Tick the Gmail box on Google's consent screen.",
  failed: "Connecting Gmail failed. Try again.",
  not_configured: "Gmail needs server settings first (listed on the card).",
  rate_limited: "Too many attempts. Wait a few minutes.",
  demo: "Connectors are available in live mode. Demo mode uses sample data.",
};

function Card({ icon, title, status, what, children }: { icon: IconName; title: string; status: Status; what: string; children?: ReactNode }) {
  return (
    <section className="card card-connector card-pad flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <h2 className="h-display flex items-center gap-2 font-semibold">
          <Icon name={icon} size={17} className="text-brand" /> {title}
        </h2>
        <Pill color={STATUS[status].color}>{STATUS[status].label}</Pill>
      </div>
      <p className="text-sm text-ink-2">{what}</p>
      {children}
    </section>
  );
}

function Missing({ names }: { names: string[] }) {
  return names.length === 0 ? null : (
    <p className="text-xs text-ink-3">
      Set in Vercel: {names.map((n, i) => (
        <span key={n}>
          {i > 0 && ", "}
          <code className="font-mono">{n}</code>
        </span>
      ))}
    </p>
  );
}

export default async function ConnectorsPage({ searchParams }: { searchParams: Promise<{ google?: string; calendar?: string }> }) {
  const { google: googleNote, calendar: calendarNote } = await searchParams;
  const { store, mode, now, settings } = await getContext();
  const e = env();
  const [connections, devices, watches] = await Promise.all([store.connections.list(), store.push.list(), store.watches.list()]);
  // An app-password connection wins over OAuth when both exist (it never expires).
  const gmail = connections.find((c) => c.provider === "gmail_imap") ?? connections.find((c) => c.provider === "google");
  const gcal = connections.find((c) => c.provider === "google_calendar");
  const missing = gmailMissing();
  const oauthReady = googleMissing().length === 0;
  const site = e.ATLAS_SITE_URL ?? "https://<your-site>";
  // Pages read through Firecrawl this month; a count from an earlier month no longer applies.
  const notes = settings.notionNotes;
  const pagesRead = settings.firecrawlUsage?.month === localDate(now, settings.timezone).slice(0, 7) ? settings.firecrawlUsage.pages : 0;

  return (
    <div className="space-y-5">
      <PageHeader title="Connectors" sub="Everything Atlas reads from, and how it reaches you. Read-only unless it says otherwise." />
      {googleNote && GOOGLE_NOTES[googleNote] && <p className="card px-4 py-3 text-sm">{GOOGLE_NOTES[googleNote]}</p>}
      {calendarNote && CALENDAR_NOTES[calendarNote] && <p className="card px-4 py-3 text-sm">{CALENDAR_NOTES[calendarNote]}</p>}

      <div className="grid gap-5 md:grid-cols-2">
        <Card
          icon="plan"
          title="Google Calendar"
          status={gcal ? (gcal.status === "error" ? "error" : "connected") : mode === "live" && oauthReady ? "ready" : "setup"}
          what="Read-only. Your calendar list (for each calendar's color) and the events on the calendars you show in Google, read live and kept in memory for five minutes, never stored. Today's calendar draws them in Google's colors. Atlas never creates, edits or deletes an event. Not connected, and your iCal address is used instead."
        >
          {gcal ? (
            <>
              <p className="text-sm">
                <span className="font-medium">{gcal.accountEmail}</span>
                <span className="text-ink-3"> · {gcal.lastSyncAt ? `read ${timeAgo(gcal.lastSyncAt, now)}` : "not read yet"}</span>
              </p>
              {gcal.status === "error" && <p className="text-sm text-bad">{gcal.lastError}</p>}
              <div className="flex flex-wrap gap-2">
                {gcal.status === "error" && (
                  <a href="/api/connect/google?for=calendar" className="btn btn-primary btn-sm">
                    Reconnect
                  </a>
                )}
                <DisconnectCalendar />
              </div>
            </>
          ) : mode === "demo" ? (
            <p className="text-xs text-ink-3">Demo mode shows sample events in Google&apos;s colors. Connect your real calendar in live mode.</p>
          ) : !oauthReady ? (
            <Missing names={googleMissing()} />
          ) : (
            <>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-2">
                <li>In Google Cloud Console, turn on the <b>Google Calendar API</b> for the project Atlas signs in with.</li>
                <li>
                  On its OAuth consent screen, <b>publish the app</b> (In production). Unverified is fine for just you; in Testing, Google signs you out every 7 days.
                </li>
                <li>Press Connect and tick both calendar boxes. Google will warn the app is unverified: continue, it is yours.</li>
              </ol>
              <a href="/api/connect/google?for=calendar" className="btn btn-primary btn-sm self-start">
                Connect Google Calendar
              </a>
            </>
          )}
        </Card>

        <Card
          icon="mail"
          title="Gmail"
          status={gmail ? (gmail.status === "error" ? "error" : "connected") : mode === "live" && missing.length === 0 ? "ready" : "setup"}
          what="Read-only. Sender, subject and labels from the last three days, sorted into reply, FYI and noise. Only job emails, and emails from companies you applied to (not their newsletters, promotions, bills or receipts), have their text read, by rules, for the kind of answer it is or the role; the one sentence that decided it is kept, never the email. No email text goes to an AI model unless you turn that on in Settings (it is off). Nothing is marked read, and nothing is sent."
        >
          {gmail ? (
            <>
              <p className="text-sm">
                <span className="font-medium">{gmail.accountEmail}</span>
                <span className="text-ink-3">
                  {" "}
                  · {gmail.provider === "gmail_imap" ? "app password" : "Google sign-in"} ·{" "}
                  {gmail.lastSyncAt ? `synced ${timeAgo(gmail.lastSyncAt, now)}` : "not synced yet"}
                </span>
              </p>
              {gmail.status === "error" && <p className="text-sm text-bad">{gmail.lastError}</p>}
              {gmail.status === "error" && gmail.provider === "gmail_imap" && <GmailAppPasswordForm defaultEmail={gmail.accountEmail} />}
              <div className="flex flex-wrap gap-2">
                {gmail.status === "error" && gmail.provider === "google" && (
                  <a href="/api/connect/google" className="btn btn-primary btn-sm">
                    Reconnect
                  </a>
                )}
                <DisconnectGmail />
              </div>
            </>
          ) : mode === "demo" ? (
            <p className="text-xs text-ink-3">Demo mode shows a sample inbox. Connect your real Gmail in live mode.</p>
          ) : missing.length > 0 ? (
            <Missing names={missing} />
          ) : (
            <>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-2">
                <li>
                  Google Account → Security: turn on <b>2-Step Verification</b> if it isn&apos;t already.
                </li>
                <li>
                  Open{" "}
                  <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener noreferrer" className="font-medium text-brand underline">
                    myaccount.google.com/apppasswords
                  </a>
                  , name it <b>Atlas</b>, and tap <b>Create</b>.
                </li>
                <li>Paste the 16-letter password below. Atlas checks it with Gmail, then stores it encrypted.</li>
              </ol>
              <GmailAppPasswordForm defaultEmail={e.ATLAS_OWNER_EMAIL ?? ""} />
              {oauthReady && (
                <p className="text-xs text-ink-3">
                  Or{" "}
                  <a href="/api/connect/google" className="underline">
                    use Google sign-in
                  </a>{" "}
                  (Google expires it every 7 days for apps it hasn&apos;t reviewed).
                </p>
              )}
            </>
          )}
        </Card>

        <Card
          icon="bell"
          title="Morning notification"
          status={!pushConfigured() ? "setup" : devices.length > 0 ? "connected" : "ready"}
          what="Around 6 AM, Atlas syncs your inbox, builds the brief and sends its first lines to your iPhone. Encrypted end to end to your device."
        >
          {pushConfigured() ? (
            <>
              <PushPanel publicKey={vapidPublicKey()} />
              {devices.length > 0 && <p className="text-xs text-ink-3">Devices: {devices.map((d) => d.device || "Browser").join(", ")}</p>}
              {!e.CRON_SECRET && <Missing names={["CRON_SECRET"]} />}
            </>
          ) : (
            <Missing names={["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", ...(e.CRON_SECRET ? [] : ["CRON_SECRET"])]} />
          )}
        </Card>

        <Card
          icon="message"
          title="Siri and Shortcuts capture"
          status={e.ATLAS_CAPTURE_TOKEN ? "connected" : "setup"}
          what="Say “Add to Atlas” and the thought lands in your backlog, or as an idea on Projects. Write-only: the shortcut can add, never read."
        >
          {e.ATLAS_CAPTURE_TOKEN ? (
            <details className="text-sm text-ink-2">
              <summary className="cursor-pointer font-medium text-ink">Build the shortcut (2 minutes)</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>Shortcuts → New → add <b>Ask for Input</b> (Text).</li>
                <li>
                  Add <b>Get Contents of URL</b>: <code className="font-mono text-xs">{site}/api/capture</code>, method POST.
                </li>
                <li>
                  Headers: <code className="font-mono text-xs">Authorization</code> = <code className="font-mono text-xs">Bearer</code> + your ATLAS_CAPTURE_TOKEN.
                </li>
                <li>
                  Request body JSON: <code className="font-mono text-xs">text</code> = Provided Input (add <code className="font-mono text-xs">kind</code> = idea for an
                  idea shortcut).
                </li>
                <li>Name it “Add to Atlas”.</li>
              </ol>
            </details>
          ) : (
            <Missing names={["ATLAS_CAPTURE_TOKEN"]} />
          )}
        </Card>

        <Card
          icon="copy"
          title="Notion notes"
          status={!e.NOTION_TOKEN ? "setup" : !notes?.roots.length || !notes.last ? "ready" : notes.last.ok ? "connected" : "error"}
          what="Atlas reads the Notion pages you list here (brainstorming, plans, projects, build approach) and their sub-pages, so Ask Atlas and the Career Mentor can cite them. Read-only: Atlas never changes anything in Notion. Read every night, or with Read now."
        >
          {e.NOTION_TOKEN ? (
            <>
              {notes?.last && (
                <p className={`text-sm break-words ${notes.last.ok ? "text-ink-2" : "text-bad"}`}>
                  {notes.last.ok ? "Last read" : "Last try"} {timeAgo(notes.last.at, now)}: {notes.last.message}
                </p>
              )}
              <NotionPagesForm pages={(notes?.roots ?? []).map((id) => `https://www.notion.so/${id.replace(/-/g, "")}`).join("\n")} live={mode === "live"} />
              <p className="text-xs text-ink-3">Each page must be shared with the Atlas connection in Notion: open it, ••• &gt; Connections &gt; Atlas.</p>
            </>
          ) : (
            <>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-2">
                <li>
                  At{" "}
                  <a href="https://www.notion.so/profile/integrations" target="_blank" rel="noopener noreferrer" className="font-medium text-brand underline">
                    notion.so/profile/integrations
                  </a>
                  , open (or create) the internal integration <b>Atlas</b> and keep only <b>Read content</b>.
                </li>
                <li>
                  Copy its secret into Vercel as <code className="font-mono text-xs">NOTION_TOKEN</code> (Sensitive, Production), then redeploy.
                </li>
                <li>Share each page to read with Atlas (••• &gt; Connections), then list them here.</li>
              </ol>
              <Missing names={["NOTION_TOKEN"]} />
            </>
          )}
        </Card>

        <Card icon="plan" title="Calendar" status={e.CALENDAR_ICS_URL ? "connected" : "setup"} what="Today's meetings in the brief, from your calendar's secret iCal address. Read-only.">
          <Missing names={e.CALENDAR_ICS_URL ? [] : ["CALENDAR_ICS_URL"]} />
        </Card>

        <Card icon="sparkle" title={aiConfigured() ? `AI model: ${aiName()}` : "AI model (Claude or Gemini)"} status={aiConfigured() ? "connected" : "setup"} what="Polishes the brief, drafts messages, digests the news and writes Ask Atlas answers. One provider at a time: Claude or Google Gemini. Without a key, everything still works from rules.">
          <Missing names={aiConfigured() ? [] : [aiMissing()]} />
          {aiConfigured() && <TestModelButton />}
        </Card>

        <Card
          icon="external"
          title="Firecrawl (reads postings)"
          status={firecrawlConfigured() ? "connected" : "setup"}
          what="Reads the full posting of each job you give a 👍, so its apply kit shows the experience, skills and pay it asks for. Read-only. Never LinkedIn, Indeed or Glassdoor. Free plan: 1,000 pages a month, and Atlas stops at 900."
        >
          <Missing names={firecrawlConfigured() ? [] : ["FIRECRAWL_API_KEY"]} />
          {firecrawlConfigured() && (
            <p className="text-xs text-ink-3">
              {pagesRead} of {READ_BUDGET.monthly} pages read this month.
            </p>
          )}
        </Card>

        <Card icon="news" title="News feeds" status="connected" what={`${FEEDS.length} allowlisted sources across politics, tech and AI. No account, no tracking.`} />
        <Card icon="jobs" title="Job boards" status="connected" what={`${watches.length} company boards watched on Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee, BambooHR and ApplicantPro. Public APIs and feeds, no account.`} />
        <Card icon="today" title="Weather" status="connected" what="Open-Meteo forecast for your city. No account, no key." />
      </div>
    </div>
  );
}
