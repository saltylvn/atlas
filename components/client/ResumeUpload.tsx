"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { readMyResumes, removeResume } from "@/app/actions/resumes";
import { Icon } from "../Icon";
import type { StoredResume } from "@/lib/domain/resumeUpload";

/**
 * Your resumes, on the Resumes page: one box per target role, each with its own Upload resume
 * button. Choosing a PDF uploads it at once to /api/resumes; a new upload replaces that role's.
 */
export function ResumeBoxes({
  roles,
  resumes,
  maxMb,
}: {
  roles: string[];
  resumes: StoredResume[];
  maxMb: number;
}) {
  if (roles.length === 0)
    return (
      <p className="text-sm text-ink-2">
        Add your target roles on Target Roles first: each one gets a box here
        for its resume.
      </p>
    );
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {roles.map((role, i) => (
        <li key={role}>
          <RoleBox
            role={role}
            rank={i + 1}
            resume={resumes.find((r) => r.label === role) ?? null}
            maxMb={maxMb}
          />
        </li>
      ))}
    </ul>
  );
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

function RoleBox({
  role,
  rank,
  resume,
  maxMb,
}: {
  role: string;
  rank: number;
  resume: StoredResume | null;
  maxMb: number;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [removing, startRemove] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > maxMb * 1_000_000)
      return setNote({
        ok: false,
        text: `The PDF is ${(file.size / 1_000_000).toFixed(1)} MB; the most is ${maxMb} MB. Export it with smaller images.`,
      });
    setBusy(true);
    setNote(null);
    try {
      const body = new FormData();
      body.set("label", role);
      body.set("file", file);
      const res = await fetch("/api/resumes", { method: "POST", body });
      const out = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        error?: string;
      } | null;
      if (out?.ok) {
        setNote({ ok: true, text: out.message ?? "Saved." });
        router.refresh();
      } else {
        setNote({
          ok: false,
          text:
            out?.error ??
            `Upload failed (${res.status}). Try again in a minute.`,
        });
      }
    } catch {
      setNote({
        ok: false,
        text: "Upload failed: no connection. Try again when you are online.",
      });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const remove = () => {
    if (
      !resume ||
      !window.confirm(`Remove your ${role} resume (${resume.fileName})?`)
    )
      return;
    startRemove(async () => {
      const out = await removeResume({ id: resume.id });
      setNote(
        out.ok
          ? { ok: true, text: out.message ?? "Removed." }
          : { ok: false, text: out.error },
      );
      if (out.ok) router.refresh();
    });
  };

  return (
    <div className="flex h-full flex-col gap-2 rounded-xl border border-line p-4">
      <p className="eyebrow">{`Role ${rank}`}</p>
      <h3 className="h-display font-medium break-words">{role}</h3>
      {resume ? (
        <p className="text-xs text-ink-3 break-words">{`${resume.fileName} · ${resume.pages} page${resume.pages === 1 ? "" : "s"} · uploaded ${day(resume.uploadedAt)}`}</p>
      ) : (
        <p className="text-xs text-ink-3">No resume yet.</p>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => upload(e.target.files?.[0])}
      />
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          className="btn btn-primary min-h-11"
          disabled={busy || removing}
          aria-busy={busy}
          onClick={() => fileRef.current?.click()}
          aria-label={`${resume ? "Replace" : "Upload"} your ${role} resume`}
        >
          {busy
            ? "Reading the PDF…"
            : resume
              ? "Replace resume"
              : "Upload resume"}
        </button>
        {resume && (
          <button
            type="button"
            className="btn btn-ghost min-h-11"
            disabled={busy || removing}
            onClick={remove}
            aria-label={`Remove your ${role} resume`}
          >
            Remove
          </button>
        )}
      </div>
      {note && (
        <p
          role="status"
          className={`text-xs break-words ${note.ok ? "text-ink-2" : "text-bad"}`}
        >
          {note.text}
        </p>
      )}
    </div>
  );
}

/** "Read my resumes": Atlas reads each uploaded PDF again and refreshes the scores and advice. */
export function ReadResumesButton({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        className="btn btn-primary btn-sm min-h-11"
        disabled={disabled || pending}
        aria-busy={pending}
        title={
          disabled
            ? "Upload a resume first"
            : "Read every uploaded PDF again and refresh the scores and advice"
        }
        onClick={() =>
          start(async () => {
            const out = await readMyResumes();
            setNote(
              out.ok
                ? { ok: true, text: out.message ?? "Read." }
                : { ok: false, text: out.error },
            );
            if (out.ok) router.refresh();
          })
        }
      >
        <Icon
          name="refresh"
          size={14}
          className={pending ? "motion-safe:animate-spin" : ""}
        />{" "}
        {pending ? "Reading your resumes…" : "Read my resumes"}
      </button>
      {note && (
        <p
          role="status"
          className={`max-w-sm text-right text-xs break-words ${note.ok ? "text-ink-2" : "text-bad"}`}
        >
          {note.text}
        </p>
      )}
    </div>
  );
}
