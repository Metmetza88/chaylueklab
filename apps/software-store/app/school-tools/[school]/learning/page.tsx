import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { toolsPageStaff } from "@/lib/school-tools/server";
import { publishLesson } from "../../actions";
import ShareLink from "../../ShareLink";
import styles from "../../tools.module.css";
import LessonEditor from "./LessonEditor";

export default async function Learning({
  params,
}: {
  params: Promise<{ school: string }>;
}) {
  const { school } = await params;
  const { db, site } = await toolsPageStaff(school, "/learning");
  const { data, error } = await db
    .from("school_learning_materials")
    .select("id,title,published")
    .eq("school_id", site.id)
    .order("created_at", { ascending: false })
    .order("id");
  if (error) throw error;
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href={`/school-tools/${school}`}>{site.name}</Link>
        <h1>คลังสื่อ ใบงาน และแบบทดสอบ</h1>
      </header>
      <section className={styles.card}>
        <h2>สร้างใบงานหรือควิซ</h2>
        <p>ใส่เนื้อหาหรือแนบลิงก์สื่อ แล้วเพิ่มคำถามปรนัยได้สูงสุด 20 ข้อ</p>
        <LessonEditor school={school} />
      </section>
      <section className={styles.card}>
        <h2>สื่อในคลัง</h2>
        {!data.length && <p>ยังไม่มีสื่อในคลัง</p>}
        <ul className={styles.list}>
          {data.map(({ id, title, published }) => (
            <li key={id}>
              <h3>{title}</h3>
              <p>{published ? "เผยแพร่แล้ว" : "ฉบับร่าง"}</p>
              <div className={styles.row}>
                <ActionForm
                  action={publishLesson.bind(null, school, id, !published)}
                  label={published ? "ปิดลิงก์สาธารณะ" : "เผยแพร่ให้นักเรียน"}
                />
                {published && (
                  <ShareLink path={`/school-tools/lesson/${id}`} qr />
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
