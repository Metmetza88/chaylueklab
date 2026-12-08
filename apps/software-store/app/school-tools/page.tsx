import Link from "next/link";
import { getViewer } from "@/lib/shop";
import { createAdmin } from "@/lib/supabase/server";
import { schoolToolsReady } from "@/lib/school-tools/server";
import { toolRoles } from "@/lib/school-tools/shared";
import styles from "./tools.module.css";

export default async function SchoolTools() {
  const ready = schoolToolsReady();
  const { user } = await getViewer();
  const { data, error } =
    ready && user
      ? await createAdmin()
          .from("school_members")
          .select("school_sites(slug,name)")
          .eq("user_id", user.id)
          .in("role", toolRoles)
      : { data: null, error: null };
  if (error) throw error;
  const schools = (data ?? []).flatMap(({ school_sites }) => {
    const site = school_sites as unknown as {
      slug: string;
      name: string;
    } | null;
    return site ? [site] : [];
  });

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href="/school-systems">ระบบโรงเรียน</Link>
        <h1>เครื่องมือสำหรับครู</h1>
        <p>จัดกีฬาสี เช็กชื่อ แจกใบงาน และเตรียมเอกสารจัดซื้อ</p>
      </header>
      <section className={styles.card}>
        <h2>พื้นที่โรงเรียน</h2>
        {!ready && (
          <p>
            พื้นที่โรงเรียนต้องเชื่อมฐานข้อมูลก่อนใช้งาน
            ลองเครื่องมือด้านล่างได้ทันที
          </p>
        )}
        {ready && !user && (
          <Link className="btn" href="/login?next=/school-tools">
            เข้าสู่ระบบสำหรับเจ้าหน้าที่
          </Link>
        )}
        {ready && user && !schools.length && (
          <p>
            บัญชีนี้ยังไม่มีสิทธิ์เจ้าหน้าที่ กรุณาติดต่อผู้ดูแลระบบของโรงเรียน
          </p>
        )}
        <ul className={styles.list}>
          {schools.map(({ slug, name }) => (
            <li key={slug}>
              <Link href={`/school-tools/${slug}`}>{name}</Link>
            </li>
          ))}
        </ul>
      </section>
      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>เตรียมเอกสารจัดซื้อ</h2>
          <p>คุมวงเงิน ทำร่างเอกสาร และส่งรายการให้ร้าน พ.สมนึก 2&amp;3</p>
          <Link className="btn" href="/budget?catalog=shop">
            เปิดเครื่องมือจัดซื้อ
          </Link>
        </section>
        <section className={styles.card}>
          <h2>ทดลองใช้</h2>
          <div className={styles.row}>
            <Link href="/demo/met-sport">เดโมกีฬาสี</Link>
            <Link href="/demo/met-attendance">เดโมเช็กชื่อ</Link>
            <Link href="/school-tools/lesson/sample">เดโมใบงานและควิซ</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
