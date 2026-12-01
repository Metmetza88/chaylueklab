import Link from "next/link";
import {
  ArrowUpRight,
  Cloud,
  FileSpreadsheet,
  MessagesSquare,
  ShieldCheck,
} from "lucide-react";
import { schoolBudgetHref, quoteHref } from "@/lib/marketplace";
import styles from "./school-buying-guide.module.css";

const standards = [
  {
    title: "นำเข้าจากไฟล์ DMC / Excel",
    detail:
      "ทีมงานช่วยเทียบคอลัมน์และนำเข้าจากไฟล์ส่งออกที่โรงเรียนจัดเตรียมตามขอบเขตงาน ให้ฝ่ายทะเบียนตรวจจำนวนรายการก่อนเริ่มใช้",
    icon: FileSpreadsheet,
  },
  {
    title: "ใช้งานผ่านเว็บบนคลาวด์",
    detail:
      "แพ็กเกจคลาวด์เปิดผ่านเบราว์เซอร์บนคอมพิวเตอร์และมือถือ ทีมงานดูแลการติดตั้งและโฮสติ้งตามระยะเวลาที่ระบุในใบเสนอราคา",
    icon: Cloud,
  },
  {
    title: "สิทธิ์การเข้าถึงและ PDPA",
    detail:
      "ระบบรับสมัครแยกสิทธิ์ตามโรงเรียนและบทบาท เอกสารผู้สมัครจัดเก็บเป็นไฟล์ส่วนตัว โรงเรียนกำหนดผู้มีสิทธิ์และระยะเวลาเก็บข้อมูลก่อนเปิดใช้จริง",
    icon: ShieldCheck,
  },
  {
    title: "เชื่อม LINE Official Account",
    detail:
      "งานเช็กชื่อสามารถกำหนดการแจ้งเตือนผ่าน LINE OA ของโรงเรียนในขอบเขตติดตั้ง คุณครูลองดูรูปแบบข้อความได้ในเดโมเช็กชื่อ",
    icon: MessagesSquare,
  },
];

const budgetSources = [
  {
    title: "เงินอุดหนุนรายหัว",
    label: "ค่าจัดการเรียนการสอน",
    detail:
      "แจ้งวัตถุประสงค์ เช่น เช็กชื่อหรืองานทะเบียน เพื่อให้ฝ่ายการเงินเทียบรายการกับแผนงานและหลักเกณฑ์ของต้นสังกัด",
  },
  {
    title: "ค่ากิจกรรมพัฒนาคุณภาพผู้เรียน",
    label: "ประเมินตามกิจกรรมในแผน",
    detail:
      "กรณีกีฬาสี เลือกตั้งสภานักเรียน หรือกิจกรรมวิชาการ ให้ระบุชื่อกิจกรรมและสิ่งส่งมอบเพื่อพิจารณาตามหลักเกณฑ์ของกิจกรรมนั้น",
  },
  {
    title: "เงินรายได้สถานศึกษา",
    label: "ตรวจแผนใช้เงินของโรงเรียน",
    detail:
      "แจ้งรอบบริการและรายการส่งมอบให้ฝ่ายการเงินตรวจตามระเบียบของโรงเรียน กรณีใช้เงินบริจาคให้ตรวจเงื่อนไขและวัตถุประสงค์ของผู้ให้ด้วย",
  },
];

export function SchoolSystemStandards({
  showBudgetLink = false,
}: {
  showBudgetLink?: boolean;
}) {
  return (
    <section
      className={styles.section}
      id="system-standards"
      aria-labelledby="system-standards-heading"
    >
      <div className={styles.heading}>
        <div>
          <span className="eyebrow">SYSTEM STANDARDS</span>
          <h2 id="system-standards-heading">มาตรฐานทางเทคนิคและความปลอดภัย</h2>
        </div>
        {showBudgetLink && (
          <Link className="btn ghost" href={schoolBudgetHref}>
            ดูแนวทางเตรียมงบและเอกสาร <ArrowUpRight size={16} />
          </Link>
        )}
      </div>
      <div className={styles.standardGrid}>
        {standards.map(({ title, detail, icon: Icon }) => (
          <article className={styles.card} key={title}>
            <span className={styles.icon}>
              <Icon aria-hidden="true" size={22} />
            </span>
            <h3>{title}</h3>
            <p>{detail}</p>
          </article>
        ))}
      </div>
      <div className={styles.links}>
        <Link href="/privacy">นโยบายความเป็นส่วนตัว</Link>
        <Link href="/demo/met-attendance">เปิดเดโมเช็กชื่อ</Link>
        <a href="https://www.ratchakitcha.soc.go.th/DATA/PDF/2565/E/140/T_0028.PDF">
          ประกาศมาตรการรักษาความปลอดภัยข้อมูล
        </a>
      </div>
    </section>
  );
}

export function SchoolBudgetGuide() {
  return (
    <section
      className={styles.section}
      id="budget-planning"
      aria-labelledby="budget-planning-heading"
    >
      <div className={styles.heading}>
        <div>
          <h2 id="budget-planning-heading">เตรียมงบและเอกสารจัดซื้อสำหรับโรงเรียน</h2>
          <p>
            ใช้ตัวอย่างเหล่านี้ประกอบการคุยกับฝ่ายพัสดุและการเงิน
            ให้โรงเรียนยืนยันแหล่งเงิน ประเภทรายจ่าย และวิธีจัดซื้อก่อนสั่งงาน
          </p>
        </div>
      </div>
      <div className={styles.budgetGrid}>
        {budgetSources.map(({ title, label, detail }) => (
          <article className={styles.card} key={title}>
            <p className={styles.label}>{label}</p>
            <h3>{title}</h3>
            <p>{detail}</p>
          </article>
        ))}
      </div>
      <div className={styles.timeline}>
        <h3>แจ้งกำหนดใช้งานก่อนขอใบเสนอราคา</h3>
        <p>
          ถ้าต้องใช้ตอนเปิดเทอมหรือจัดกิจกรรม ให้ระบุวันเริ่มใช้ วันตรวจรับ
          และวันสุดท้ายที่ฝ่ายพัสดุต้องการเอกสาร
          สำหรับงบประมาณของรัฐ หนึ่งปีงบประมาณเริ่ม 1 ตุลาคม
          และสิ้นสุด 30 กันยายนของปีถัดไป
          ส่วนวันได้รับเงินให้ยืนยันกับฝ่ายการเงินของโรงเรียน
        </p>
        <ol>
          <li>ครูผู้รับผิดชอบหรือหัวหน้า ICT ลองเดโมและระบุงานที่ต้องการ</li>
          <li>ฝ่ายพัสดุหรือการเงินแจ้งแหล่งเงิน รอบบริการ และรายการเอกสารที่ใช้</li>
          <li>ทีมงานจัดทำใบเสนอราคา ระบุระยะเวลา สิทธิ์ใช้งาน และรายการส่งมอบให้โรงเรียนพิจารณา</li>
        </ol>
        <div className={styles.links}>
          <a href="#procurement-samples">ดาวน์โหลดตัวอย่างเอกสารจัดซื้อ</a>
          <Link className="btn" href={quoteHref()}>
            เตรียมใบเสนอราคา <ArrowUpRight size={16} />
          </Link>
        </div>
      </div>
      <nav className={styles.links} aria-label="แหล่งอ้างอิงสำหรับฝ่ายพัสดุ">
        <a href="https://www.obec.go.th/%E0%B9%81%E0%B8%99%E0%B8%A7%E0%B8%97%E0%B8%B2%E0%B8%87%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%94%E0%B8%B3%E0%B9%80%E0%B8%99%E0%B8%B4%E0%B8%99%E0%B8%87%E0%B8%B2%E0%B8%99%E0%B8%95%E0%B8%B2%E0%B8%A1%E0%B9%82/">
          คู่มือเงินอุดหนุน สพฐ. ปีงบประมาณ 2569
        </a>
        <a href="https://www.bb.go.th/topic-detail.php?id=5649">
          พระราชบัญญัติวิธีการงบประมาณ
        </a>
      </nav>
    </section>
  );
}
