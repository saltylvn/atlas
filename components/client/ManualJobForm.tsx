"use client";

import { useRouter } from "next/navigation";
import { useActionState, useRef, useState, useTransition } from "react";
import { previewManualJob, saveManualJob } from "@/app/actions/market";
import { Pill } from "@/components/ui";

// Add a LinkedIn job by hand (lib/domain/manualJob.ts): paste, read, check, save. Atlas never opens
// LinkedIn; the link is kept as a reference only.

const field = "field min-h-11 w-full text-base md:text-sm";

export function ManualJobForm() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [read, readAction, reading] = useActionState(previewManualJob, null);
  const [saving, start] = useTransition();
  const [saved, setSaved] = useState<{ ok: boolean; text: string } | null>(null);
  const p = read?.ok ? read.data : null;

  return (
    <form ref={form} action={readAction} className="space-y-3" onChange={() => setSaved(null)}>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs font-medium text-ink-2">
          Job title (as LinkedIn shows it)
          <input name="title" required maxLength={200} className={`${field} mt-1`} placeholder="Solutions Engineer" />
        </label>
        <label className="text-xs font-medium text-ink-2">
          Company
          <input name="company" maxLength={160} className={`${field} mt-1`} />
        </label>
        <label className="text-xs font-medium text-ink-2">
          Location
          <input name="location" maxLength={120} className={`${field} mt-1`} placeholder="Salt Lake City, UT, or United States" />
        </label>
        <label className="text-xs font-medium text-ink-2">
          Work mode
          <select name="mode" defaultValue="remote" className={`${field} mt-1`}>
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">On-site</option>
          </select>
        </label>
        <label className="text-xs font-medium text-ink-2">
          Pay, if shown (optional)
          <input name="pay" maxLength={120} className={`${field} mt-1`} placeholder="$110K/yr - $140K/yr" />
        </label>
        <label className="text-xs font-medium text-ink-2">
          LinkedIn link (optional, kept as a reference; never opened)
          <input name="link" type="url" inputMode="url" maxLength={600} className={`${field} mt-1`} placeholder="https://www.linkedin.com/jobs/view/…" />
        </label>
      </div>
      <label className="block text-xs font-medium text-ink-2">
        Job description (paste all of it)
        <textarea name="description" required rows={8} maxLength={20000} className={`${field} mt-1 font-normal`} />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="btn btn-ghost btn-sm min-h-11" disabled={reading}>
          {reading ? "Reading…" : "Read it"}
        </button>
        {p && (
          <button
            type="button"
            className="btn btn-primary btn-sm min-h-11"
            disabled={saving}
            onClick={() =>
              start(async () => {
                const r = await saveManualJob(new FormData(form.current!));
                setSaved({ ok: r.ok, text: r.ok ? (r.message ?? "Saved.") : r.error });
                if (r.ok) {
                  form.current?.reset();
                  router.refresh();
                }
              })
            }
          >
            {saving ? "Saving…" : "Save to market data"}
          </button>
        )}
      </div>
      {read && !read.ok && <p role="status" className="text-sm text-bad">{read.error}</p>}
      {p && !saved?.ok && (
        <div role="status" className="rounded-lg border border-line p-3 text-sm">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {p.title}
            {p.company && <span className="text-ink-2">at {p.company}</span>}
            <Pill color="var(--c-grey)">LinkedIn, added by you</Pill>
          </p>
          <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
            <div><dt className="inline text-ink-3">Kind: </dt><dd className="inline">{p.family}</dd></div>
            <div><dt className="inline text-ink-3">Level: </dt><dd className="inline">{p.level}</dd></div>
            <div><dt className="inline text-ink-3">Where: </dt><dd className="inline">{p.where}</dd></div>
            <div><dt className="inline text-ink-3">Pay: </dt><dd className="inline">{p.pay}</dd></div>
            <div><dt className="inline text-ink-3">Experience: </dt><dd className="inline">{p.years}</dd></div>
            <div><dt className="inline text-ink-3">Your target role: </dt><dd className="inline">{p.role ?? "None of yours"}</dd></div>
          </dl>
          <p className="mt-2 text-xs text-ink-2 break-words">
            <span className="text-ink-3">Skills read: </span>
            {p.skills.length ? p.skills.join(", ") : "none Atlas recognizes"}
            {p.certs.length ? ` · Certifications: ${p.certs.join(", ")}` : ""}
          </p>
          {!p.linked && <p className="mt-1 text-xs text-ink-3">No LinkedIn job link recognized: it is saved without one.</p>}
          <p className="mt-1 text-xs text-ink-3">Not right? Fix the title, location or work mode above and press Read it again.</p>
        </div>
      )}
      {saved && <p role="status" className={`text-sm ${saved.ok ? "text-ink-2" : "text-bad"}`}>{saved.text}</p>}
    </form>
  );
}
