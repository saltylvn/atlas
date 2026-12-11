"use client";

import { useActionState, useOptimistic, useState, useTransition } from "react";
import { hue } from "@/components/ui";
import type { ActionResult } from "@/app/actions/_shared";
import { addApplication, draftAnswersFromResume, findMoreJobs, findPastApplications, markApplied, rateMatch, saveAnswers, setApplicationFlags, setApplicationRole, placeJobMail, setApplicationStatus, setSkills, matchFit } from "@/app/actions/career";
import type { FitResult } from "@/lib/knowledge/jobFit";
import { ANSWER_BANK, BANK_TRACK_LABEL, type BankTrack } from "@/lib/domain/careerPrep";
import { BOARD } from "@/lib/domain/applications";
import { MORE_BUTTON } from "@/lib/domain/moreMatches";
import { Icon } from "../Icon";

/**
 * The search button above Good fits. It sets the Career desk to work, now: the Scout reads
 * the boards, the Analyst refreshes its report, and the Applications Agent adds up to 5 new
 * jobs to the Good fits list below.
 */
export function FindMoreButtons() {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const find = () =>
    start(async () => {
      setNote(null);
      const res = await findMoreJobs();
      setNote(res.ok ? { ok: true, text: res.message ?? "Done." } : { ok: false, text: res.error });
    });
  return (
    <div className="space-y-2">
      <button type="button" className="btn btn-primary justify-start text-left" disabled={pending} aria-busy={pending} onClick={find}>
        <Icon name="refresh" size={16} /> {pending ? "Scout, Analyst and Applications are working…" : MORE_BUTTON}
      </button>
      {note && (
        <p role="status" className={`text-sm break-words ${note.ok ? "text-ink-2" : "text-bad"}`}>
          {note.text}
        </p>
      )}
    </div>
  );
}

/**
 * Thumbs on a match. Up: you want it, so it goes to the jobs you want. Tap it again, or
 * thumbs down, and it goes back. Perfect fit is a stronger thumbs up: more like it found,
 * and the Career Mentor's attention.
 */
export function MatchButtons({ id, rating, queued }: { id: string; rating: number; queued: boolean }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useOptimistic(rating);
  const [inQueue, setInQueue] = useState(queued);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const rate = (r: number) =>
    start(async () => {
      const next = value === r ? 0 : r;
      setValue(next);
      setNote(null);
      const res = await rateMatch(id, next);
      if (!res.ok) return setNote({ ok: false, text: res.error });
      setInQueue(res.data?.queued ?? false);
      if (res.message) setNote({ ok: true, text: res.message });
    });
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        aria-pressed={value === 1}
        aria-label={value === 1 ? "Wanted: in the jobs you want. Tap to take it back" : "Want it: add to the jobs you want"}
        title="Want it: it goes to the jobs you want"
        disabled={pending}
        onClick={() => rate(1)}
        className={`btn btn-ghost btn-sm !px-2 ${value === 1 ? "!border-good !text-good" : ""}`}
      >
        👍
      </button>
      <button
        type="button"
        aria-pressed={value === 2}
        aria-label={value === 2 ? "Perfect fit: a job you most want. Tap to take it back" : "Perfect fit: a job you most want"}
        title="Perfect fit: more jobs like it, and the Career Mentor plans how to land it"
        disabled={pending}
        onClick={() => rate(2)}
        className={`btn btn-ghost btn-sm ${value === 2 ? "!border-brand !text-brand" : ""}`}
      >
        <span aria-hidden="true">★</span> Perfect fit
      </button>
      <button
        type="button"
        aria-pressed={value === -1}
        aria-label="Not a fit"
        title="Not a fit: fewer like it"
        disabled={pending}
        onClick={() => rate(-1)}
        className={`btn btn-ghost btn-sm !px-2 ${value === -1 ? "!border-bad !text-bad" : ""}`}
      >
        👎
      </button>
      {inQueue && <span className="text-xs font-medium text-brand">You want it</span>}
      {note && <span className={`text-xs ${note.ok ? "text-ink-3" : "text-bad"}`}>{note.text}</span>}
    </span>
  );
}

/** "I applied": logs the application you made on the company's site, on the Pipeline as Applied. */
export function AppliedButton({ matchId, url }: { matchId: string; url: string }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
          <Icon name="external" size={14} /> Open the posting
        </a>
      )}
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await markApplied(matchId);
            setNote(r.ok ? { ok: true, text: r.message ?? "Done" } : { ok: false, text: r.error });
          })
        }
      >
        <Icon name="check" size={14} /> I applied
      </button>
      {note && <span className={`text-xs ${note.ok ? "text-ink-2" : "text-bad"}`} role="status">{note.text}</span>}
    </div>
  );
}

/**
 * Tailored and Warm on one application (Step 0 of the agent plan): saved as you tick. The
 * funnel on the Tracker compares reply rates by both, so marking them sharpens what it learns.
 */
export function ApplicationFlags({ id, tailored, warm }: { id: string; tailored: boolean | null; warm: boolean | null }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useState({ tailored, warm });
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const flip = (key: "tailored" | "warm", on: boolean) => {
    const next = { ...value, [key]: on };
    setValue(next);
    start(async () => {
      const r = await setApplicationFlags(id, next);
      setNote(r.ok ? { ok: true, text: "Saved" } : { ok: false, text: r.error });
    });
  };
  const box = (key: "tailored" | "warm", label: string, hint: string) => (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="size-5 accent-[var(--brand)]" checked={value[key] === true} disabled={pending} onChange={(e) => flip(key, e.target.checked)} aria-describedby={`${key}-${id}`} />
      <span>
        {label}
        <span id={`${key}-${id}`} className="block text-xs text-ink-3">
          {value[key] === null ? "Not marked yet. " : ""}
          {hint}
        </span>
      </span>
    </label>
  );
  return (
    <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
      {box("tailored", "Tailored", "You changed the resume or wrote a note for this job")}
      {box("warm", "Warm", "You knew someone there, or were referred")}
      {note && (
        <span role="status" className={`self-center text-xs ${note.ok ? "text-ink-3" : "text-bad"}`}>
          {note.text}
        </span>
      )}
    </div>
  );
}

/** Moves an application between board columns. */
export function StatusPicker({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useOptimistic(status);
  return (
    <select
      aria-label="Status"
      className="field !min-h-[30px] !py-0.5 text-xs"
      value={value}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value;
        start(async () => {
          setValue(next);
          await setApplicationStatus(id, next);
        });
      }}
    >
      {BOARD.map((c) => (
        <option key={c.status} value={c.status}>
          {c.title}
        </option>
      ))}
    </select>
  );
}

/**
 * Fills in the role on an application the tracker logged without one. You type the title
 * as posted; "Counts as" is which of your target roles it belongs to (worked out from the
 * title unless you choose).
 */
export function ApplicationRoleForm({ id, company, roles }: { id: string; company: string; roles: string[] }) {
  const [role, setRole] = useState("");
  const [target, setTarget] = useState("");
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await setApplicationRole(id, role, target);
          setNote(r.ok ? { ok: true, text: r.message ?? "Saved" } : { ok: false, text: r.error });
        });
      }}
    >
      <label className="min-w-0 flex-1 basis-56">
        <span className="sr-only">Role you applied for at {company}</span>
        <input className="field text-sm" value={role} onChange={(e) => setRole(e.target.value)} placeholder="Role you applied for" maxLength={160} required minLength={2} />
      </label>
      <label>
        <span className="sr-only">Which target role it counts as</span>
        <select className="field text-sm" value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">Counts as: work it out</option>
          {roles.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </label>
      <button className="btn btn-ghost btn-sm min-h-[40px]" disabled={pending || role.trim().length < 2}>
        {pending ? "Saving…" : "Save"}
      </button>
      {note && (
        <span className={`text-xs ${note.ok ? "text-good" : "text-bad"}`} role="status">
          {note.text}
        </span>
      )}
    </form>
  );
}

export function FindPastApplicationsButton() {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await findPastApplications();
            setNote(r.ok ? { ok: true, text: r.message ?? "Done" } : { ok: false, text: r.error });
          })
        }
      >
        <Icon name="mail" size={14} /> {pending ? "Searching Gmail…" : "Find past applications in Gmail"}
      </button>
      {note && <span className={`text-xs ${note.ok ? "text-ink-2" : "text-bad"}`}>{note.text}</span>}
    </span>
  );
}

export function AddApplicationForm() {
  const [state, action, pending] = useActionState(addApplication, null as ActionResult | null);
  return (
    <form action={action} className="grid gap-2 sm:grid-cols-2">
      <input name="company" required maxLength={160} placeholder="Company" className="field" />
      <input name="role" required maxLength={200} placeholder="Role" className="field" />
      <input name="url" type="url" maxLength={600} placeholder="Job link (optional)" className="field" />
      <input name="payText" maxLength={40} placeholder="Pay (optional)" className="field" />
      <select name="status" className="field" defaultValue="applied">
        {BOARD.map((c) => (
          <option key={c.status} value={c.status}>
            {c.title}
          </option>
        ))}
      </select>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className="btn btn-primary btn-sm" disabled={pending}>
          <Icon name="plus" size={14} /> Add application
        </button>
        {state && <span className={`text-xs ${state.ok ? "text-good" : "text-bad"}`}>{state.ok ? state.message : state.error}</span>}
      </div>
    </form>
  );
}

/** Copies text to the clipboard. */
export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      }}
    >
      <Icon name={copied ? "check" : "copy"} size={14} /> {copied ? "Copied" : label}
    </button>
  );
}

/**
 * Your answer bank: write each answer once; {company} and {role} are filled in per job.
 * "Draft from my resume" fills only the empty boxes, from your Master Resume, and marks
 * them as drafts. Nothing is saved until you press Save.
 */
export function AnswerBankForm({ saved }: { saved: Record<string, string> }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(ANSWER_BANK.map((q) => [q.id, saved[q.id] ?? ""])));
  const [drafted, setDrafted] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const [drafting, startDraft] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const written = ANSWER_BANK.filter((q) => (values[q.id] ?? "").trim()).length;
  const tracks: BankTrack[] = ["contact", "common"];
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveAnswers(values);
          if (r.ok) setDrafted(new Set());
          setNote(r.ok ? { ok: true, text: r.message ?? "Saved" } : { ok: false, text: r.error });
        });
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-ghost btn-sm min-h-[40px]"
          disabled={drafting}
          onClick={() =>
            startDraft(async () => {
              const r = await draftAnswersFromResume();
              if (!r.ok) return setNote({ ok: false, text: r.error });
              const fill = Object.entries(r.data?.drafts ?? {}).filter(([k]) => !(values[k] ?? "").trim());
              setValues((v) => ({ ...v, ...Object.fromEntries(fill) }));
              setDrafted((d) => new Set([...d, ...fill.map(([k]) => k)]));
              setNote({ ok: true, text: fill.length ? `${fill.length} empty answer${fill.length === 1 ? "" : "s"} drafted from ${r.data?.from ?? "your resume"}. Edit them, then Save.` : "Every answer that can be drafted is already written." });
            })
          }
        >
          <Icon name="sparkle" size={14} /> {drafting ? "Reading your resume…" : "Draft from my resume"}
        </button>
        <span className="text-xs text-ink-3">
          {written} of {ANSWER_BANK.length} written. Drafts only fill empty boxes, use your resume&apos;s own words, and are not saved until you press Save.
        </span>
      </div>
      {tracks.map((track) => (
        <fieldset key={track} className="space-y-3">
          <legend className="eyebrow mb-1">{BANK_TRACK_LABEL[track]}</legend>
          {ANSWER_BANK.filter((q) => q.track === track).map((q) => (
            <label key={q.id} className="block">
              <span className="label flex flex-wrap items-center gap-2">
                {q.question.replace("{company}", "[company]")}
                {drafted.has(q.id) && <span className="pill text-[0.7rem]" style={hue("var(--c-ai)")}>Draft: review before saving</span>}
              </span>
              {q.hint && <span className="mb-1 block text-xs text-ink-3">{q.hint}</span>}
              <textarea
                className="field min-h-[72px] text-sm"
                maxLength={3000}
                placeholder={q.starter || "Write your answer once; Atlas reuses it on every application."}
                value={values[q.id] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [q.id]: e.target.value }))}
              />
            </label>
          ))}
        </fieldset>
      ))}
      <p className="text-xs text-ink-3">Demographic and EEO questions (gender, race, veteran and disability status) are not here on purpose: answer them on each form yourself.</p>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary btn-sm" disabled={pending}>
          Save answers
        </button>
        {note && (
          <span className={`text-xs break-words ${note.ok ? "text-good" : "text-bad"}`} role="status">
            {note.text}
          </span>
        )}
      </div>
    </form>
  );
}

/** Tick the skills you already have; the rest of what employers ask for are your gaps. */
export function SkillPicker({ groups, have }: { groups: { group: string; skills: { name: string; count: number }[] }[]; have: string[] }) {
  const [mine, setMine] = useState<Set<string>>(new Set(have));
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const toggle = (n: string) =>
    setMine((s) => {
      const x = new Set(s);
      if (x.has(n)) x.delete(n);
      else x.add(n);
      return x;
    });
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        {groups.map((g) => (
          <fieldset key={g.group}>
            <legend className="eyebrow mb-1.5">{g.group}</legend>
            <div className="flex flex-wrap gap-1.5">
              {g.skills.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  aria-pressed={mine.has(s.name)}
                  onClick={() => toggle(s.name)}
                  className={`btn btn-sm ${mine.has(s.name) ? "btn-primary" : "btn-ghost"}`}
                >
                  {mine.has(s.name) && <Icon name="check" size={13} />} {s.name}
                  {s.count > 0 && <span className="text-[0.7rem] opacity-70">· {s.count}</span>}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await setSkills([...mine]);
              setNote(r.ok ? { ok: true, text: r.message ?? "Saved" } : { ok: false, text: r.error });
            })
          }
        >
          Save my skills
        </button>
        {note && <span className={`text-xs ${note.ok ? "text-good" : "text-bad"}`}>{note.text}</span>}
      </div>
    </div>
  );
}

const FIT_COLOR: Record<string, string> = { strong: "var(--c-green)", partial: "var(--c-warn)", weak: "var(--c-red)", unknown: "var(--c-grey)" };

/** "How do I fit?": searches your resumes for this job and shows the fit, the gaps and which resume to send. */
export function FitButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<FitResult | null>(null);
  const [error, setError] = useState("");
  return (
    <>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        disabled={pending}
        aria-expanded={Boolean(result)}
        onClick={() =>
          result
            ? setResult(null)
            : start(async () => {
                setError("");
                const r = await matchFit(id);
                if (r.ok && r.data) setResult(r.data);
                else if (!r.ok) setError(r.error);
              })
        }
      >
        <Icon name="sparkle" size={14} /> {pending ? "Reading your resumes…" : result ? "Hide fit" : "How do I fit?"}
      </button>
      {error && <span className="text-xs text-bad">{error}</span>}
      {result && (
        <div className="mt-2 w-full rounded-lg border border-line bg-surface-2 p-3 text-sm" role="status">
          {result.passages.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="pill" style={{ "--pc": FIT_COLOR[result.fit.fit] } as React.CSSProperties}>
                {result.fit.fit === "unknown" ? "Fit not scored" : `${result.fit.fit[0]!.toUpperCase()}${result.fit.fit.slice(1)} fit`}
              </span>
              {result.fit.resume && <span className="text-xs text-ink-2">Send: {result.fit.resume} resume</span>}
              <span className="text-xs text-ink-3">{result.fit.mode === "model" ? "Judged from your resume passages" : "Skills compared by rules"}</span>
            </div>
          )}
          {/* Plain text only. */}
          {result.fit.reasons.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {result.fit.reasons.map((r) => (
                <li key={r} className="break-words">
                  {r}
                </li>
              ))}
            </ul>
          )}
          {result.fit.gaps.length > 0 && (
            <>
              <p className="eyebrow mt-2">Gaps</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-2">
                {result.fit.gaps.map((g) => (
                  <li key={g} className="break-words">
                    {g}
                  </li>
                ))}
              </ul>
            </>
          )}
          {result.passages.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-ink-3">Resume passages used ({result.fit.citations.length} of {result.passages.length})</summary>
              <ul className="mt-1 space-y-1.5">
                {result.passages.map((p) => (
                  <li key={p.id} className={`text-xs break-words ${result.fit.citations.includes(p.n) ? "text-ink-2" : "text-ink-3"}`}>
                    <span className="font-medium">
                      [{p.n}] {p.title}
                    </span>{" "}
                    {p.content.slice(0, 260)}
                    {p.content.length > 260 ? "…" : ""}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {result.note && <p className="mt-2 text-xs text-ink-3">{result.note}</p>}
        </div>
      )}
    </>
  );
}

/**
 * For a job email the tracker could not place: one button per application it could be
 * about, and one to log it as a new application. Your answer is where the email goes.
 */
export function PlaceMailButtons({ messageId, company, choices }: { messageId: string; company: string; choices: { id: string; role: string; stage: string }[] }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const place = (choice: string) =>
    start(async () => {
      const r = await placeJobMail(messageId, choice);
      setNote(r.ok ? { ok: true, text: r.message ?? "Done" } : { ok: false, text: r.error });
    });
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Which ${company} application this email is about`}>
      {choices.map((c) => (
        <button key={c.id} type="button" className="btn btn-ghost btn-sm !h-auto min-h-[44px] max-w-full text-left whitespace-normal sm:min-h-[32px]" disabled={pending} onClick={() => place(c.id)}>
          {c.role} · {c.stage}
        </button>
      ))}
      <button type="button" className="btn btn-ghost btn-sm min-h-[44px] sm:min-h-[32px]" disabled={pending} onClick={() => place("new")}>
        <Icon name="plus" size={14} /> A new application
      </button>
      {note && (
        <span role="status" className={`text-xs ${note.ok ? "text-ink-2" : "text-bad"}`}>
          {note.text}
        </span>
      )}
    </div>
  );
}
