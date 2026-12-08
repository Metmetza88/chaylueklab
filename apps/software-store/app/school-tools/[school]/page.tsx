import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { toolsPageStaff } from "@/lib/school-tools/server";
import type { SportEvent } from "@/lib/school-tools/shared";
import { createEvent } from "../actions";
import styles from "../tools.module.css";

export default async function SchoolWorkspace({
  params,
}: {
  params: Promise<{ school: string }>;
}) {
  const { school } = await params;
  const { db, site } = await toolsPageStaff(school);
  const { data, error } = await db
    .from("school_sport_events")
    .select("id,title,event_date,published,closed")
    .eq("school_id", site.id)
    .order("event_date", { ascending: false })
    .order("id");
  if (error) throw error;
  const events = data as Pick<
    SportEvent,
    "id" | "title" | "event_date" | "published" | "closed"
  >[];
  const root = `/school-tools/${school}`;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href="/school-tools">เครื่องมือสำหรับครู</Link>
        <h1>{site.name}</h1>
        <nav className={styles.row} aria-label="งานโรงเรียน">
          <Link href="#sports">กีฬาสีและกิจกรรม</Link>
          <Link href={`${root}/attendance`}>เช็กชื่อและแจ้ง LINE</Link>
          <Link href={`${root}/learning`}>คลังสื่อและควิซ</Link>
          <Link href="/budget?catalog=shop">จัดซื้อและขอใบเสนอราคา</Link>
        </nav>
      </header>
      <div className={styles.grid} id="sports">
        <section className={styles.card}>
          <h2>กีฬาสีและกิจกรรม</h2>
          {!events.length && (
            <p>สร้างงานเพื่อเริ่มจัดตารางแข่งและเปิดจอคะแนน</p>
          )}
          <ul className={styles.list}>
            {events.map((event) => (
              <li key={event.id}>
                <Link href={`${root}/sport/${event.id}`}>{event.title}</Link>
                <p>
                  {event.event_date} ·{" "}
                  {event.closed
                    ? "ปิดรับผลแล้ว"
                    : event.published
                      ? "เผยแพร่ตารางแล้ว"
                      : "ฉบับร่าง"}
                </p>
              </li>
            ))}
          </ul>
        </section>
        <section className={styles.card}>
          <h2>สร้างงานใหม่</h2>
          <ActionForm action={createEvent.bind(null, school)} label="สร้างงาน">
            <label>
              ชื่องาน
              <input name="title" required maxLength={120} />
            </label>
            <label>
              วันที่จัดงาน
              <input type="date" name="day" required />
            </label>
            <label>
              คณะสี (2–8 สี บรรทัดละสี)
              <textarea
                name="teams"
                rows={4}
                required
                maxLength={400}
                placeholder={"สีฟ้า\nสีเขียว"}
              />
            </label>
          </ActionForm>
        </section>
      </div>
    </div>
  );
}
