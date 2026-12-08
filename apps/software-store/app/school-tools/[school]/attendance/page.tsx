import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { schoolLineToken, toolsPageStaff } from "@/lib/school-tools/server";
import {
  attendanceStatus,
  date,
  type AttendanceSummary,
} from "@/lib/school-tools/shared";
import { saveAttendance, saveStudent } from "../../actions";
import styles from "../../tools.module.css";
import AttendanceReport from "./AttendanceReport";

export const maxDuration = 60;

type Filters = {
  room?: string;
  day?: string;
  from?: string;
  to?: string;
  student?: string;
};
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" }).format(
    new Date(),
  );

export default async function Attendance({
  params,
  searchParams,
}: {
  params: Promise<{ school: string }>;
  searchParams: Promise<Filters>;
}) {
  const { school } = await params;
  const { db, site } = await toolsPageStaff(school, "/attendance");
  const filters = await searchParams;
  const day = date.safeParse(filters.day).data ?? today();
  const from = date.safeParse(filters.from).data ?? day.slice(0, 7) + "-01";
  const to = date.safeParse(filters.to).data ?? day;
  const { data: roomRows, error: roomError } = await db.rpc(
    "school_attendance_rooms",
    { p_school: site.id },
  );
  if (roomError) throw roomError;
  const rooms = (roomRows as { room: string }[])
    .map((row) => row.room)
    .sort((a, b) => a.localeCompare(b, "th", { numeric: true }));
  const room =
    filters.room && rooms.includes(filters.room) ? filters.room : rooms[0];
  const { data: roster, error: rosterError } = room
    ? await db
        .from("school_attendance_students")
        .select("id,code,name,guardian_line_id")
        .eq("school_id", site.id)
        .eq("room", room)
        .order("code")
    : { data: [], error: null };
  if (rosterError) throw rosterError;
  const students = roster ?? [];
  const selected = students.find(({ id }) => id === filters.student);
  const tokenConfigured = Boolean(schoolLineToken(school));
  const base = `/school-tools/${school}/attendance`;
  const [records, summary] =
    room && students.length
      ? await Promise.all([
          db
            .from("school_attendance_records")
            .select("student_id,status")
            .eq("school_id", site.id)
            .eq("attendance_date", day)
            .in(
              "student_id",
              students.map(({ id }) => id),
            ),
          from <= to
            ? db.rpc("school_attendance_summary", {
                p_school: site.id,
                p_room: room,
                p_from: from,
                p_to: to,
              })
            : { data: [], error: null },
        ])
      : [
          { data: [], error: null },
          { data: [], error: null },
        ];
  if (records.error || summary.error) throw records.error ?? summary.error;
  const saved = new Map(
    (records.data ?? []).map(({ student_id, status }) => [student_id, status]),
  );

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href={`/school-tools/${school}`}>{site.name}</Link>
        <h1>เช็กชื่อและแจ้งผู้ปกครอง</h1>
      </header>
      <section className={styles.card}>
        <h2>เลือกห้องและวันที่</h2>
        <form action={base} className={styles.fields}>
          {room && (
            <label>
              ห้องเรียน
              <select name="room" defaultValue={room}>
                {rooms.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            วันเช็กชื่อ
            <input type="date" name="day" defaultValue={day} required />
          </label>
          <label>
            รายงานตั้งแต่
            <input type="date" name="from" defaultValue={from} required />
          </label>
          <label>
            ถึง
            <input type="date" name="to" defaultValue={to} required />
          </label>
          <button type="submit" className="btn ghost">
            แสดงข้อมูล
          </button>
        </form>
      </section>
      {room && (
        <section className={styles.card}>
          <h2>
            เช็กชื่อ {room} · {day}
          </h2>
          <p>
            {tokenConfigured
              ? "ปุ่มบันทึกและแจ้ง LINE จะส่งเฉพาะขาดหรือมาสาย ไปยังผู้ปกครองที่ผูก LINE แล้ว"
              : "โรงเรียนยังไม่ได้ตั้งค่า LINE OA สำหรับส่งแจ้งเตือน สามารถบันทึกและออกรายงานได้"}
          </p>
          <ActionForm
            key={`${room}-${day}`}
            action={saveAttendance.bind(null, school, room, day)}
            label="บันทึกการมาเรียน"
            secondarySubmitLabel={
              tokenConfigured ? "บันทึกและแจ้ง LINE" : undefined
            }
            resetOnSuccess={false}
          >
            <ul className={styles.list}>
              {students.map(({ id, code, name, guardian_line_id }) => (
                <li key={id}>
                  <fieldset className={styles.question}>
                    <legend>
                      {code} · {name}
                    </legend>
                    <div className={styles.status}>
                      {Object.entries(attendanceStatus).map(
                        ([status, label]) => (
                          <label key={status}>
                            <input
                              type="radio"
                              name={id}
                              value={status}
                              defaultChecked={saved.get(id) === status}
                            />
                            {label}
                          </label>
                        ),
                      )}
                    </div>
                    <div className={styles.row}>
                      <small>
                        {guardian_line_id ? "ผูก LINE แล้ว" : "ยังไม่ผูก LINE"}
                      </small>
                      <Link
                        href={`${base}?${new URLSearchParams({ room, day, from, to, student: id })}#roster`}
                      >
                        แก้ข้อมูลนักเรียน
                      </Link>
                    </div>
                  </fieldset>
                </li>
              ))}
            </ul>
          </ActionForm>
        </section>
      )}
      <section className={styles.card} id="roster">
        <h2>{selected ? "แก้ข้อมูลนักเรียน" : "เพิ่มนักเรียน"}</h2>
        <ActionForm
          key={selected?.id ?? room ?? ""}
          action={saveStudent.bind(null, school)}
          label="บันทึกรายชื่อนักเรียน"
        >
          <div className={styles.fields}>
            <label>
              รหัสนักเรียน
              <input
                name="code"
                maxLength={32}
                required
                defaultValue={selected?.code}
                readOnly={Boolean(selected)}
              />
            </label>
            <label>
              ชื่อ–นามสกุล
              <input
                name="name"
                maxLength={120}
                required
                defaultValue={selected?.name}
              />
            </label>
            <label>
              ห้องเรียน
              <input name="room" maxLength={40} required defaultValue={room} />
            </label>
            <label>
              LINE User ID ของผู้ปกครอง (ถ้ามี)
              <input
                name="guardian"
                maxLength={33}
                defaultValue={selected?.guardian_line_id ?? ""}
                pattern="U[0-9a-f]{32}"
                autoComplete="off"
              />
            </label>
          </div>
          <label className={styles.check}>
            <input type="checkbox" name="verified" />
            ตรวจสอบว่า ID เป็นของผู้ปกครองใน LINE OA โรงเรียน
            และได้รับอนุญาตให้แจ้งแล้ว
          </label>
          {selected && (
            <Link
              href={`${base}?${new URLSearchParams({ room: room!, day, from, to })}#roster`}
            >
              กลับไปเพิ่มรายชื่อ
            </Link>
          )}
        </ActionForm>
      </section>
      {room && (
        <section className={styles.card}>
          <h2>
            สรุปการมาเรียน {room} · {from} ถึง {to}
          </h2>
          {from <= to ? (
            <AttendanceReport
              report={(summary.data ?? []) as AttendanceSummary[]}
              from={from}
              to={to}
            />
          ) : (
            <p role="alert">วันที่เริ่มรายงานต้องไม่เกินวันสิ้นสุด</p>
          )}
        </section>
      )}
    </div>
  );
}
