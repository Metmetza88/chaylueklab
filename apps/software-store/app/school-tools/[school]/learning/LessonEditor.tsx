"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import { createLesson } from "../../actions";
import styles from "../../tools.module.css";

export default function LessonEditor({ school }: { school: string }) {
  const [count, setCount] = useState(0);
  return (
    <ActionForm
      action={createLesson.bind(null, school)}
      label="บันทึกเข้าคลังสื่อ"
    >
      <label>
        ชื่อใบงานหรือแบบทดสอบ
        <input name="title" maxLength={120} required />
      </label>
      <label>
        เนื้อหาใบงาน
        <textarea name="worksheet" maxLength={5000} rows={6} />
      </label>
      <label>
        ลิงก์สื่อการสอน HTTPS (ถ้ามี)
        <input name="media" type="url" maxLength={500} placeholder="https://" />
      </label>
      {Array.from({ length: count }, (_, index) => (
        <fieldset key={index} className={styles.question}>
          <legend>ข้อ {index + 1}</legend>
          <label>
            คำถาม
            <input name="prompt" maxLength={240} required />
          </label>
          <div className={styles.fields}>
            {[0, 1, 2, 3].map((option) => (
              <label key={option}>
                ตัวเลือก {option + 1}
                <input
                  name={`option-${index}-${option}`}
                  maxLength={120}
                  required
                />
              </label>
            ))}
          </div>
          <label>
            คำตอบที่ถูกต้อง
            <select name={`answer-${index}`}>
              {[0, 1, 2, 3].map((option) => (
                <option key={option} value={option}>
                  ตัวเลือก {option + 1}
                </option>
              ))}
            </select>
          </label>
        </fieldset>
      ))}
      <div className={styles.row}>
        {count < 20 && (
          <button
            type="button"
            className="btn ghost"
            onClick={() => setCount(count + 1)}
          >
            เพิ่มคำถาม
          </button>
        )}
        {count > 0 && (
          <button
            type="button"
            className="btn ghost"
            onClick={() => setCount(count - 1)}
          >
            ลบคำถามข้อสุดท้าย
          </button>
        )}
      </div>
    </ActionForm>
  );
}
