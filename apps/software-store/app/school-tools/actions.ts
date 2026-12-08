"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { State } from "@/app/actions";
import { rateLimit } from "@/lib/rate-limit";
import { notifyGuardians } from "@/lib/school-tools/line";
import {
  date,
  mediaUrl,
  questionsSchema,
  statusSchema,
  text,
  uuid,
} from "@/lib/school-tools/shared";
import {
  readLesson,
  schoolLineToken,
  toolsStaff,
} from "@/lib/school-tools/server";

const eventForm = z.object({ title: text(120), day: date, teams: text(400) });
const index = z
  .string()
  .regex(/^[0-7]$/)
  .transform(Number);
const score = z
  .string()
  .regex(/^\d{1,3}$/)
  .transform(Number);
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const invalid = { error: "กรุณาตรวจข้อมูลที่กรอกอีกครั้ง" };

async function change(work: () => Promise<State>): Promise<State> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof z.ZodError) return invalid;
    if (
      error instanceof Error &&
      ["FORBIDDEN", "UNAUTHENTICATED"].includes(error.message)
    ) {
      return { error: "บัญชีนี้ไม่มีสิทธิ์จัดการข้อมูลของโรงเรียน" };
    }
    return { error: "ดำเนินการไม่สำเร็จ กรุณาโหลดหน้าอีกครั้งแล้วลองใหม่" };
  }
}

export async function createEvent(
  slug: string,
  _: State,
  form: FormData,
): Promise<State> {
  return change(async () => {
    const { db, site } = await toolsStaff(slug);
    const parsed = eventForm.safeParse(Object.fromEntries(form));
    if (!parsed.success) return invalid;
    const { title, day } = parsed.data;
    const teams = parsed.data.teams
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);
    if (
      teams.length < 2 ||
      teams.length > 8 ||
      new Set(teams).size !== teams.length ||
      teams.some((team) => team.length > 40)
    ) {
      return { error: "กรอกชื่อคณะสี 2–8 สี บรรทัดละสี ชื่อต้องไม่ซ้ำกัน" };
    }
    const { error } = await db
      .from("school_sport_events")
      .insert({ school_id: site.id, title, event_date: day, teams });
    if (error) throw error;
    revalidatePath(`/school-tools/${slug}`);
    return { success: "สร้างงานแล้ว เปิดงานจากรายการเพื่อเพิ่มตารางแข่ง" };
  });
}

async function staffEvent(slug: string, id: string) {
  const staff = await toolsStaff(slug);
  const { data: event, error } = await staff.db
    .from("school_sport_events")
    .select("id,teams,closed,published")
    .eq("id", uuid.parse(id))
    .eq("school_id", staff.site.id)
    .single();
  if (error || !event) throw new Error("FORBIDDEN");
  return { ...staff, event };
}

export async function editSport(
  slug: string,
  id: string,
  task: string,
  _: State,
  form: FormData,
): Promise<State> {
  return change(async () => {
    const { db, event } = await staffEvent(slug, id);
    const values = Object.fromEntries(form);
    let success: string;
    if (task === "match" || task === "activity") {
      if (event.closed) return { error: "งานนี้ปิดรับผลแล้ว" };
      const schedule = z
        .object({ title: text(120), field: text(80), starts_at: time })
        .parse(values);
      const isMatch = task === "match";
      const teams = isMatch
        ? z.object({ home: index, away: index }).parse(values)
        : null;
      if (
        teams &&
        (teams.home === teams.away ||
          Math.max(teams.home, teams.away) >= event.teams.length)
      ) {
        return { error: "เลือกคณะสีคนละสี" };
      }
      const { error } = await db.from("school_sport_matches").insert({
        ...schedule,
        ...teams,
        event_id: id,
        format: isMatch ? "match" : "points",
      });
      if (error) throw error;
      success = "เพิ่มรายการในตารางแข่งแล้ว";
    } else if (task === "score" || task === "points") {
      if (event.closed) return { error: "งานนี้ปิดรับผลแล้ว" };
      const matchId = uuid.parse(form.get("matchId"));
      const scores =
        task === "score"
          ? z.object({ home_score: score, away_score: score }).parse(values)
          : {
              points_awarded: event.teams.map((_: string, i: number) =>
                score.parse(form.get(`points-${i}`)),
              ),
            };
      const { error } = await db
        .from("school_sport_matches")
        .update(scores)
        .eq("id", matchId)
        .eq("event_id", id)
        .eq("format", task === "score" ? "match" : "points")
        .select("id")
        .single();
      if (error) throw error;
      success = "บันทึกผลแล้ว";
    } else if (task === "certificate") {
      if (!event.closed || !event.published)
        return { error: "เผยแพร่และปิดรับผลก่อนออกเกียรติบัตร" };
      const parsed = z
        .object({ recipient: text(24_200), award: text(120) })
        .safeParse(values);
      if (!parsed.success) return invalid;
      const recipients = [
        ...new Set(
          parsed.data.recipient
            .split(/\r?\n/)
            .map((name) => name.trim())
            .filter(Boolean),
        ),
      ];
      if (
        recipients.length > 200 ||
        recipients.some((name) => name.length > 120)
      ) {
        return {
          error:
            "ใส่ชื่อบรรทัดละคน สูงสุด 200 คนต่อชุด ชื่อละไม่เกิน 120 ตัวอักษร",
        };
      }
      const { error } = await db.from("school_sport_certificates").upsert(
        recipients.map((recipient) => ({
          recipient,
          award: parsed.data.award,
          event_id: id,
        })),
        { onConflict: "event_id,recipient,award", ignoreDuplicates: true },
      );
      if (error) throw error;
      success = `เกียรติบัตรพร้อมดาวน์โหลด ${recipients.length} ราย ส่งลิงก์ให้ผู้รับเป็นรายบุคคล`;
    } else if (task === "publish" || task === "unpublish" || task === "close") {
      const patch =
        task === "close" ? { closed: true } : { published: task === "publish" };
      const { error } = await db
        .from("school_sport_events")
        .update(patch)
        .eq("id", id);
      if (error) throw error;
      success =
        task === "close"
          ? "ปิดรับผลแล้ว"
          : task === "publish"
            ? "เผยแพร่ลิงก์แล้ว"
            : "ปิดลิงก์สาธารณะแล้ว";
    } else {
      return invalid;
    }
    revalidatePath(`/school-tools/${slug}/sport/${id}`);
    return { success };
  });
}

export async function saveStudent(
  slug: string,
  _: State,
  form: FormData,
): Promise<State> {
  return change(async () => {
    const { db, site } = await toolsStaff(slug);
    const parsed = z
      .object({
        name: text(120),
        code: text(32),
        room: text(40),
        guardian: z
          .string()
          .trim()
          .regex(/^(?:U[0-9a-f]{32})?$/),
      })
      .safeParse(Object.fromEntries(form));
    if (!parsed.success) return invalid;
    const { guardian, ...student } = parsed.data;
    if (guardian && form.get("verified") !== "on")
      return {
        error: "กรุณายืนยันว่าตรวจสอบ LINE ผู้ปกครองและสิทธิ์ในการแจ้งแล้ว",
      };
    const { error } = await db
      .from("school_attendance_students")
      .upsert(
        { ...student, school_id: site.id, guardian_line_id: guardian || null },
        { onConflict: "school_id,code" },
      );
    if (error) throw error;
    revalidatePath(`/school-tools/${slug}/attendance`);
    return { success: "บันทึกรายชื่อนักเรียนแล้ว" };
  });
}

export async function saveAttendance(
  slug: string,
  room: string,
  day: string,
  _: State,
  form: FormData,
): Promise<State> {
  return change(async () => {
    const { db, site, user } = await toolsStaff(slug);
    if (!date.safeParse(day).success || !text(40).safeParse(room).success)
      return invalid;
    const { data: students, error: rosterError } = await db
      .from("school_attendance_students")
      .select("id,name,guardian_line_id")
      .eq("school_id", site.id)
      .eq("room", room);
    if (rosterError) throw rosterError;
    const rows = students.flatMap((student) => {
      const field = form.get(student.id);
      if (!field) return [];
      return [
        {
          student_id: student.id,
          status: statusSchema.parse(field),
          school_id: site.id,
          attendance_date: day,
        },
      ];
    });
    if (!rows.length) return { error: "เลือกสถานะให้นักเรียนอย่างน้อยหนึ่งคน" };
    const notify = form.get("intent") === "notify";
    const token = notify ? schoolLineToken(slug) : undefined;
    if (
      notify &&
      (!token || rows.length > 100 || rows.length !== students.length)
    ) {
      return {
        error:
          "ตรวจการตั้งค่า LINE OA และเช็กชื่อให้ครบทั้งห้อง (สูงสุด 100 คนต่อครั้ง)",
      };
    }
    if (notify) {
      try {
        await rateLimit(
          "school-attendance-notify",
          `${site.id}:${user.id}`,
          6,
          60,
        );
      } catch {
        return { error: "ส่งหลายครั้งเกินไป กรุณารอหนึ่งนาทีแล้วลองใหม่" };
      }
    }
    const { error } = await db
      .from("school_attendance_records")
      .upsert(rows, { onConflict: "school_id,student_id,attendance_date" });
    if (error) throw error;
    revalidatePath(`/school-tools/${slug}/attendance`);
    if (!token) return { success: `บันทึกการมาเรียน ${rows.length} คนแล้ว` };

    const counts = await notifyGuardians(db, site, day, token, rows, students);
    return {
      success: `บันทึกแล้ว · LINE รับคำขอ ${counts.accepted} ราย · เคยส่งแล้ว ${counts.previous} ราย · ยังไม่ผูก LINE ${counts.unlinked} ราย`,
      ...(counts.failed || counts.expired
        ? {
            error: `ส่งไม่สำเร็จ ${counts.failed} ราย ลองส่งซ้ำได้ภายใน 24 ชม. · พ้นเวลาลองส่งซ้ำ ${counts.expired} ราย`,
          }
        : {}),
    };
  });
}

export async function createLesson(
  slug: string,
  _: State,
  form: FormData,
): Promise<State> {
  return change(async () => {
    const { db, site } = await toolsStaff(slug);
    const title = text(120).parse(form.get("title"));
    const worksheet = z.string().trim().max(5000).parse(form.get("worksheet"));
    const media = String(form.get("media") ?? "").trim();
    const media_url = media ? mediaUrl.parse(media) : null;
    const prompts = form.getAll("prompt");
    if (prompts.length > 20) return invalid;
    const questions = questionsSchema.parse(
      prompts.map((prompt, i) => ({
        prompt,
        options: [0, 1, 2, 3].map((option) =>
          form.get(`option-${i}-${option}`),
        ),
        answer: Number(
          z.enum(["0", "1", "2", "3"]).parse(form.get(`answer-${i}`)),
        ),
      })),
    );
    if (!worksheet && !media_url && !questions.length)
      return {
        error: "เพิ่มเนื้อหาใบงาน ลิงก์สื่อ หรือคำถามอย่างน้อยหนึ่งข้อ",
      };
    const { error } = await db
      .from("school_learning_materials")
      .insert({ school_id: site.id, title, worksheet, media_url, questions });
    if (error) throw error;
    revalidatePath(`/school-tools/${slug}/learning`);
    return { success: "บันทึกสื่อแล้ว เปิดเผยแพร่จากรายการคลังสื่อ" };
  });
}

export async function publishLesson(
  slug: string,
  id: string,
  published: boolean,
): Promise<State> {
  return change(async () => {
    const { db, site } = await toolsStaff(slug);
    const { error } = await db
      .from("school_learning_materials")
      .update({ published: z.boolean().parse(published) })
      .eq("id", uuid.parse(id))
      .eq("school_id", site.id)
      .select("id")
      .single();
    if (error) throw error;
    revalidatePath(`/school-tools/${slug}/learning`);
    return { success: published ? "เผยแพร่สื่อแล้ว" : "ปิดลิงก์สาธารณะแล้ว" };
  });
}

export async function gradeQuiz(
  id: string,
  _: State,
  form: FormData,
): Promise<State> {
  return change(async () => {
    const lesson = await readLesson(id);
    if (!lesson?.questions.length) return { error: "แบบทดสอบนี้ปิดอยู่" };
    const answers = lesson.questions.map((_, i) => form.get(`question-${i}`));
    if (
      answers.some(
        (answer) => typeof answer !== "string" || !/^[0-3]$/.test(answer),
      )
    ) {
      return { error: "กรุณาตอบให้ครบทุกข้อ" };
    }
    const score = lesson.questions.filter(
      ({ answer }, i) => answer === Number(answers[i]),
    ).length;
    return { success: `ได้ ${score} / ${lesson.questions.length} คะแนน` };
  });
}
