// Referrals (owner's request, 30 Nov 2026): a warm introduction raises reply rates more than
// anything else, so each contact can have a company, and a Top 10 job at that company says
// "you know Sam there" and ranks higher. Pure.
//
//   sameCompany    two company names are the same after case, punctuation and a trailing suffix
//                  (inc, llc, ltd, corp, corporation, co, company) are dropped: "Acme, Inc." is "acme",
//                  "Acme" is not "Acme Robotics". outcomes.ts companyKey is not reused: it strips "labs"
//                  anywhere and lacks corporation and company, so it would call two firms the same
//   referralAt     the contact who works at a company: their `company` field only, never a mention in
//                  notes (a note like "applied to Acme" is not someone you know there)
//   referralsFor   each contact whose company is in the Top 10, with their jobs, in Top 10 order

import type { Contact } from "./types";
import type { TopJob } from "./topTen";

/** Added to a Top 10 job's score when you know someone at its company. */
export const REFERRAL_BONUS = 15;

const SUFFIX = /\s(inc|llc|ltd|corp|corporation|co|company)$/;

/** A company name for comparing: lowercase, punctuation dropped, one trailing suffix dropped. */
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(SUFFIX, "");

export function sameCompany(a: string, b: string): boolean {
  const x = key(a);
  return x !== "" && x === key(b);
}

/** The first contact whose company field is this company, or undefined. */
export function referralAt<T extends Pick<Contact, "company">>(company: string, contacts: readonly T[]): T | undefined {
  return contacts.find((p) => Boolean(p.company) && sameCompany(p.company ?? "", company));
}

/**
 * The company to write on a contact: only when one was typed, or the contact already has one (blank
 * then clears it to null), so a database without the column never gets the key from a contact with none.
 */
export function companyPatch(entered: string, current: string | null | undefined): { company?: string | null } {
  if (entered) return { company: entered };
  return current ? { company: null } : {};
}

export interface ReferralGroup {
  contact: Contact;
  jobs: { id: string; title: string; company: string }[];
}

export function referralsFor(jobs: readonly Pick<TopJob, "id" | "title" | "company">[], contacts: readonly Contact[]): ReferralGroup[] {
  const out: ReferralGroup[] = [];
  for (const contact of contacts) {
    const theirs = jobs.filter((j) => referralAt(j.company, [contact])).map(({ id, title, company }) => ({ id, title, company }));
    if (theirs.length) out.push({ contact, jobs: theirs });
  }
  return out;
}
