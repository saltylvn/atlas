"use client";

import { followUpToPlan, insightToPlan, prepToPlan } from "@/app/actions/career";
import { ActionButton } from "./TopTenActions";

// "Add to Plan" on a Career Mentor insight (components/MentorCard.tsx) and on a follow-up due (Jobs).
// And on an interview that is coming (Job hunt today). All only put a task on today's Plan; nothing is sent.

export function AddInsightToPlan({ insightId }: { insightId: string }) {
  return <ActionButton label="Add to Plan" busy="Adding…" run={() => insightToPlan(insightId)} />;
}

export function AddFollowUpToPlan({ applicationId }: { applicationId: string }) {
  return <ActionButton label="Add to Plan" busy="Adding…" run={() => followUpToPlan(applicationId)} />;
}

export function AddPrepToPlan({ interviewId }: { interviewId: string }) {
  return <ActionButton label="Add to Plan" busy="Adding…" run={() => prepToPlan(interviewId)} />;
}
