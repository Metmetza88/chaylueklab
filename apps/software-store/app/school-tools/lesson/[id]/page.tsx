import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import { readLesson } from "@/lib/school-tools/server";
import { gradeQuiz } from "../../actions";
import styles from "../../tools.module.css";

export default async function Lesson({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const lesson = await readLesson(id);
  if (!lesson) notFound();
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        {id === "sample" && <p>ตัวอย่างใบงาน</p>}
        <h1>{lesson.title}</h1>
      </header>
      {(lesson.worksheet || lesson.media_url) && (
        <section className={styles.card}>
          <h2>ใบงานและสื่อการสอน</h2>
          {lesson.worksheet && (
            <p className={styles.worksheet}>{lesson.worksheet}</p>
          )}
          <div className={styles.row}>
            {lesson.worksheet && (
              <a
                className="btn ghost"
                href={`/api/school-tools/worksheet/${id}`}
              >
                ดาวน์โหลดใบงาน PDF
              </a>
            )}
            {lesson.media_url && (
              <a href={lesson.media_url} target="_blank" rel="noreferrer">
                เปิดลิงก์สื่อการสอน
              </a>
            )}
          </div>
        </section>
      )}
      {lesson.questions.length > 0 && (
        <section className={styles.card}>
          <h2>แบบทดสอบ</h2>
          <p>เลือกคำตอบหนึ่งตัวเลือกในแต่ละข้อ กดส่งเพื่อดูคะแนนทันที</p>
          <ActionForm
            action={gradeQuiz.bind(null, id)}
            label="ส่งคำตอบและดูคะแนน"
            resetOnSuccess={false}
          >
            {lesson.questions.map(({ prompt, options }, index) => (
              <fieldset key={index} className={styles.question}>
                <legend>
                  {index + 1}. {prompt}
                </legend>
                {options.map((option, i) => (
                  <label key={i} className={styles.option}>
                    <input
                      type="radio"
                      name={`question-${index}`}
                      value={i}
                      required
                    />
                    {option}
                  </label>
                ))}
              </fieldset>
            ))}
          </ActionForm>
        </section>
      )}
    </div>
  );
}
