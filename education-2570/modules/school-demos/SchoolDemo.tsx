import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { downloadCsv } from "./csv";
import {
  GraduationCap,
  Check,
  Download,
  FileCheck,
} from "lucide-react";
type Application = {
  no: string;
  grade: string;
  status: "submitted" | "approved" | "rejected" | "needs_documents";
  documents: boolean;
};
const labels = {
  submitted: "รอตรวจสอบ",
  approved: "อนุมัติ",
  rejected: "ไม่ผ่าน",
  needs_documents: "ขอเอกสารเพิ่ม",
};
const tabs = [
  ["overview", "ภาพรวม"],
  ["website", "เว็บไซต์โรงเรียน"],
  ["apply", "สมัครเรียน"],
  ["review", "ตรวจใบสมัคร"],
  ["results", "ตรวจสอบผล"],
  ["rounds", "รอบรับสมัคร"],
  ["settings", "ตั้งค่าโรงเรียน"],
];
export default function SchoolDemo({ product }: { product: string }) {
  const isSchoolPro = product === "met-school-pro";
  const [tab, setTab] = useState(isSchoolPro ? "website" : "overview");
  const [printTarget, setPrintTarget] = useState<Application | null>(null);
  const [apps, setApps] = useState<Application[]>([]);
  const [grade, setGrade] = useState("ม.1");
  const [documents, setDocuments] = useState(true);
  const [isOpen, setIsOpen] = useState(true);
  const [published, setPublished] = useState(false);
  const [school, setSchool] = useState("โรงเรียนสาธิตเมตศึกษา (สมมติ)");
  const [color, setColor] = useState("#8e7bff");
  const [notice, setNotice] = useState("");
  const [news, setNews] = useState([
    "ประกาศเปิดรับสมัครนักเรียน ปีการศึกษา 2570",
  ]);
  const [selected, setSelected] = useState(
    "ประกาศกำหนดการรายงานตัว (ข้อมูลสมมติ)",
  );
  useEffect(() => {
    const clearPrintTarget = () => setPrintTarget(null);
    window.addEventListener("afterprint", clearPrintTarget);
    return () => window.removeEventListener("afterprint", clearPrintTarget);
  }, []);
  const move = (id: string) => {
    setTab(id);
    setNotice("");
  };
  function apply() {
    if (!isOpen) {
      setNotice("รอบรับสมัครปิดอยู่");
      return;
    }
    const no = `DEMO-2570-${String(apps.length + 1).padStart(4, "0")}`;
    setApps((old) => [...old, { no, grade, status: "submitted", documents }]);
    setNotice(
      `ส่งใบสมัคร ${no} แล้ว — ใช้ชื่อนักเรียนและผู้ปกครองสมมติเท่านั้น`,
    );
  }
  function exportCsv() {
    downloadCsv("demo-admissions.csv", [
      ["เลขที่ใบสมัคร", "ชั้น", "ชื่อสมมติ", "สถานะ"],
      ...apps.map((a) => [a.no, a.grade, "นักเรียนสมมติ เมตศึกษา", labels[a.status]]),
    ]);
  }
  function printApplication(application: Application) {
    flushSync(() => setPrintTarget(application));
    window.print();
  }
  return (
    <section className="school-demo-workspace">
      <div className="school-demo-layout">
        <aside aria-label="เมนูในเดโม">
          <span className="school-demo-brand">
            <GraduationCap size={24} />
            <span>
              MET<small>SCHOOL WORKSPACE</small>
            </span>
          </span>
          {tabs
            .filter(([id]) => isSchoolPro === ["website", "settings"].includes(id))
            .map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => move(id)}
              >
                {label}
              </button>
            ))}
        </aside>
        <div className="school-demo-content" style={{ borderTopColor: color }}>
          {!isSchoolPro && <p className="eyebrow">{school}</p>}
          {tab === "overview" && (
            <>
              <h2>ภาพรวมการรับสมัคร</h2>
              <p className="muted">
                ปีการศึกษา 2570 · จำนวนคำนวณจากใบสมัครที่คุณทดลองในหน้านี้
              </p>
              <div className="stats-grid">
                {[
                  ["ใบสมัครทั้งหมด", apps.length],
                  [
                    "รอตรวจ",
                    apps.filter((a) =>
                      ["submitted", "needs_documents"].includes(a.status),
                    ).length,
                  ],
                  [
                    "อนุมัติ",
                    apps.filter((a) => a.status === "approved").length,
                  ],
                  ["เอกสารครบ", apps.filter((a) => a.documents).length],
                ].map(([label, n]) => (
                  <div className="stat-card" key={label}>
                    <span>{label}</span>
                    <strong>{n}</strong>
                  </div>
                ))}
              </div>
              <div className="panel stack">
                <h3>เริ่มสำรวจระบบ</h3>
                <p className="muted">
                  ลองสมัครเรียนหนึ่งรายการ จากนั้นเข้าตรวจใบสมัคร อนุมัติ
                  และประกาศผล
                </p>
                <div className="row">
                  <button className="btn" onClick={() => move("apply")}>
                    ทดลองสมัครเรียน →
                  </button>
                  <button className="btn ghost" onClick={() => move("review")}>
                    ตรวจใบสมัคร
                  </button>
                </div>
              </div>
              <div className="info-grid">
                {[
                  ["สมัครออนไลน์", "เลือกชั้นเรียนและแนบชุดเอกสารสมมติ"],
                  [
                    "ทดลองบทบาทผู้สมัครและเจ้าหน้าที่",
                    "ตรวจใบสมัครและประกาศผลจากข้อมูลสมมติ",
                  ],
                ].map(([h, p]) => (
                  <div className="panel" key={h}>
                    <FileCheck size={22} color={color} />
                    <h3>{h}</h3>
                    <p className="muted">{p}</p>
                  </div>
                ))}
              </div>
            </>
          )}
          {tab === "website" && (
            <>
              <div className="school-hero">
                <div className="school-card-logo" style={{ color }}>
                  M
                </div>
                <span className="eyebrow">ปีการศึกษา 2570</span>
                <h2>{school}</h2>
                <p className="muted">
                  พื้นที่แห่งการเรียนรู้และโอกาสใหม่
                  ตัวอย่างเว็บไซต์ประชาสัมพันธ์โรงเรียน
                </p>
                <a className="button secondary" href="/demo/met-admission">
                  ทดลองขั้นตอนสมัครเรียน →
                </a>
              </div>
              <h3 style={{ marginTop: 25 }}>ข่าวสารและประกาศ</h3>
              {news.map((n, i) => (
                <article
                  className="panel"
                  style={{ marginTop: 15 }}
                  key={n + i}
                >
                  <span className="eyebrow">
                    ข่าวประชาสัมพันธ์ · ข้อมูลสมมติ
                  </span>
                  <h3>{n}</h3>
                  <p className="muted">
                    ติดตามขั้นตอนการสมัครและตรวจสอบสถานะผ่านพื้นที่ผู้ปกครอง
                  </p>
                </article>
              ))}
              <details className="panel" style={{ marginTop: 20 }}>
                <summary>ทดลองจัดการข่าว (บทบาทผู้ดูแลสมมติ)</summary>
                <div className="stack" style={{ marginTop: 15 }}>
                  <label>
                    เลือกข่าวตัวอย่าง
                    <select
                      value={selected}
                      onChange={(e) => setSelected(e.target.value)}
                    >
                      <option>ประกาศกำหนดการรายงานตัว (ข้อมูลสมมติ)</option>
                      <option>กิจกรรมเปิดบ้านวิชาการ (ข้อมูลสมมติ)</option>
                      <option>ปฏิทินการศึกษา (ข้อมูลสมมติ)</option>
                    </select>
                  </label>
                  <button
                    className="btn ghost"
                    onClick={() => {
                      setNews((old) => [selected, ...old]);
                      setNotice("เผยแพร่ข่าวตัวอย่างแล้ว");
                    }}
                  >
                    เผยแพร่ข่าวตัวอย่าง
                  </button>
                  {news.length > 0 && (
                    <button
                      className="btn ghost"
                      onClick={() => setNews((old) => old.slice(1))}
                    >
                      นำข่าวล่าสุดออก
                    </button>
                  )}
                </div>
              </details>
            </>
          )}
          {tab === "apply" && (
            <>
              <h2>สมัครเรียนออนไลน์</h2>
              <p className="muted">
                เพื่อความเป็นส่วนตัว ระบบทดลองกำหนดชื่อและข้อมูลสมมติให้
              </p>
              <form
                className="panel stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  apply();
                }}
              >
                <span className="status">
                  {isOpen ? "เปิดรับสมัคร" : "ปิดรับสมัคร"}
                </span>
                <div className="form-grid">
                  <label>
                    ชื่อ-นามสกุลนักเรียน
                    <input readOnly value="นักเรียนสมมติ เมตศึกษา" />
                  </label>
                  <label>
                    ผู้ปกครอง
                    <input readOnly value="ผู้ปกครองสมมติ เมตศึกษา" />
                  </label>
                  <label>
                    เบอร์โทรศัพท์
                    <input readOnly value="ไม่เก็บเบอร์โทรใน Demo" />
                  </label>
                  <label>
                    ระดับชั้น
                    <select
                      value={grade}
                      onChange={(e) => setGrade(e.target.value)}
                    >
                      <option>ม.1</option>
                      <option>ม.4</option>
                    </select>
                  </label>
                </div>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={documents}
                    onChange={(e) => setDocuments(e.target.checked)}
                  />
                  แนบชุดเอกสารจำลอง (ไม่มีไฟล์หรือข้อมูลจริง)
                </label>
                <p className="muted">
                  ข้อมูลนี้ใช้ทดลองเท่านั้น ไม่เป็นการสมัครเรียนจริง
                </p>
                <button className="btn" disabled={!isOpen}>
                  ส่งใบสมัครตัวอย่าง <Check size={16} />
                </button>
              </form>
            </>
          )}
          {(tab === "review" || tab === "results") && (
            <>
              <div className="row spaced">
                <h2>
                  {tab === "review"
                    ? "ตรวจใบสมัคร (บทบาทเจ้าหน้าที่สมมติ)"
                    : "ติดตามสถานะและผลการสมัคร"}
                </h2>
                {tab === "review" && (
                  <button className="btn ghost" onClick={exportCsv}>
                    <Download size={15} /> CSV
                  </button>
                )}
              </div>
              {!apps.length ? (
                <div className="empty panel">
                  <p>ยังไม่มีใบสมัครทดลอง</p>
                  <button className="btn" onClick={() => move("apply")}>
                    ทดลองสมัครเรียน
                  </button>
                </div>
              ) : (
                apps.map((a) => (
                  <article
                    className="panel stack"
                    style={{ marginTop: 18 }}
                    key={a.no}
                  >
                    <div className="row spaced">
                      <h3>{a.no}</h3>
                      <span className="status">
                        {tab === "results" &&
                        ["approved", "rejected"].includes(a.status) &&
                        !published
                          ? "รอประกาศผล"
                          : labels[a.status]}
                      </span>
                    </div>
                    <p>นักเรียนสมมติ เมตศึกษา · {a.grade}</p>
                    <p className="muted">
                      เอกสาร:{" "}
                      {a.documents
                        ? "แนบเอกสารจำลองแล้ว"
                        : "ยังไม่มีเอกสารจำลอง"}
                    </p>
                    {tab === "review" && (
                      <div className="row">
                        {(
                          ["needs_documents", "approved", "rejected"] as const
                        ).map((status) => (
                          <button
                            className="btn ghost"
                            key={status}
                            onClick={() => {
                              setApps((old) =>
                                old.map((x) =>
                                  x.no === a.no ? { ...x, status } : x,
                                ),
                              );
                              setNotice(`บันทึกสถานะ ${labels[status]} แล้ว`);
                            }}
                          >
                            {labels[status]}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => printApplication(a)}
                    >
                      พิมพ์ใบสมัครตัวอย่าง / บันทึก PDF
                    </button>
                  </article>
                ))
              )}
            </>
          )}
          {tab === "rounds" && (
            <>
              <h2>รอบรับสมัคร</h2>
              <p className="muted">
                ทดลองเปิด/ปิด และประกาศผล ไม่เปลี่ยนข้อมูลของโรงเรียนจริง
              </p>
              <div className="panel stack">
                <h3>รอบทั่วไป ปีการศึกษา 2570</h3>
                <p className="muted">
                  ม.1 / ม.4 · สถานะ {isOpen ? "เปิดรับสมัคร" : "ปิดรับสมัคร"}
                </p>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={isOpen}
                    onChange={(e) => setIsOpen(e.target.checked)}
                  />
                  เปิดรับสมัคร
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={published}
                    onChange={(e) => setPublished(e.target.checked)}
                  />
                  ประกาศผลการคัดเลือก
                </label>
                <button className="btn ghost" onClick={() => move("results")}>
                  ดูหน้าตรวจสอบผล →
                </button>
              </div>
            </>
          )}
          {tab === "settings" && (
            <>
              <h2>ตั้งค่าโรงเรียน</h2>
              <p className="muted">
                เลือกชุดโรงเรียนสมมติและสี เพื่อทดลองการปรับแต่งแบรนด์
              </p>
              <div className="panel stack">
                <label>
                  โรงเรียนตัวอย่าง
                  <select
                    value={school}
                    onChange={(e) => setSchool(e.target.value)}
                  >
                    <option>โรงเรียนสาธิตเมตศึกษา (สมมติ)</option>
                    <option>โรงเรียนอนาคตวิทยา (สมมติ)</option>
                    <option>โรงเรียนเทคโนโลยีศึกษา (สมมติ)</option>
                  </select>
                </label>
                <label>
                  สีประจำโรงเรียน
                  <select
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                  >
                    <option value="#8e7bff">ม่วง</option>
                    <option value="#5bdecf">เขียว Cyan</option>
                    <option value="#78aaff">น้ำเงิน</option>
                  </select>
                </label>
                <p className="muted">
                  การตั้งค่าในเดโมมีผลกับเว็บไซต์ตัวอย่างบนหน้านี้
                </p>
                <button
                  className="btn"
                  onClick={() => {
                    move("website");
                    setNotice("เปลี่ยนการตั้งค่าทดลองแล้ว");
                  }}
                >
                  ดูเว็บไซต์โรงเรียน →
                </button>
              </div>
            </>
          )}
          {notice && (
            <p className="notice" role="status">
              {notice}
            </p>
          )}
        </div>
      </div>
      {printTarget && (
        <article className="school-demo-print" aria-hidden="true">
          <h1>MET Admission · ใบสมัครตัวอย่าง</h1>
          <p>ข้อมูลสมมติสำหรับสาธิต โดย WORAMET AI LAB</p>
          <dl>
            <dt>โรงเรียน</dt><dd>{school}</dd>
            <dt>ปีการศึกษา</dt><dd>2570</dd>
            <dt>เลขที่ใบสมัคร</dt><dd>{printTarget.no}</dd>
            <dt>ชั้นเรียน</dt><dd>{printTarget.grade}</dd>
            <dt>ชื่อนักเรียน</dt><dd>นักเรียนสมมติ เมตศึกษา</dd>
            <dt>ชื่อผู้ปกครอง</dt><dd>ผู้ปกครองสมมติ เมตศึกษา</dd>
          </dl>
          <p>เอกสารตัวอย่างนี้ใช้เพื่อทดลองเดโมเท่านั้น</p>
        </article>
      )}
    </section>
  );
}
