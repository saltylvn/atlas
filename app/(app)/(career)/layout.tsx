import type { ReactNode } from "react";

// Everything inside the Career tab: Good fits and the apply queues on the hub, then
// the Tracker, Target Roles and Setup. On a phone, the desk's row of tabs (DeskNav, in the app
// layout) moves between them; the sidebar does it on a laptop.
export default function CareerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-4">
      {children}
    </div>
  );
}
