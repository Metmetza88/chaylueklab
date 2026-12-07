import { useState } from "react";
import { createRoot } from "react-dom/client";
import { RotateCcw } from "lucide-react";
import SchoolDemo from "./SchoolDemo";
import SportDemo from "./SportDemo";
import AttendanceDemo from "./AttendanceDemo";
import "./school-demos.css";

const demos = {
  "met-school-pro": () => <SchoolDemo product="met-school-pro" />,
  "met-admission": () => <SchoolDemo product="met-admission" />,
  "met-attendance": AttendanceDemo,
  "met-sport": SportDemo,
};

function DemoSession({ slug }: { slug: keyof typeof demos }) {
  const [session, setSession] = useState(0);
  const Demo = demos[slug];

  return (
    <div className="school-demo-session">
      <div className="school-demo-toolbar no-print">
        <button
          type="button"
          className="button secondary"
          onClick={() => setSession((last) => last + 1)}
        >
          <RotateCcw size={16} aria-hidden="true" /> เริ่มทดลองใหม่
        </button>
        <span role="status">
          {session > 0 && <span key={session}>เริ่มการทดลองใหม่แล้ว</span>}
        </span>
      </div>
      <Demo key={session} />
    </div>
  );
}

export function mountSchoolDemo(element: HTMLElement, slug: string) {
  if (!Object.hasOwn(demos, slug)) throw new Error("Unknown school demo");
  const root = createRoot(element);
  root.render(<DemoSession slug={slug as keyof typeof demos} />);
  return () => root.unmount();
}
