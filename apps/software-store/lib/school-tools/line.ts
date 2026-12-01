import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { attendanceStatus, type AttendanceStatus } from "./shared";

type Recipient = { id: string; name: string; guardian_line_id: string | null };
type Notice = { student_id: string; status: AttendanceStatus };

export async function notifyGuardians(
  db: SupabaseClient,
  school: { id: string; name: string },
  day: string,
  token: string,
  records: Notice[],
  students: Recipient[],
) {
  const byId = new Map(students.map((student) => [student.id, student]));
  const notices = records.filter(
    ({ status }) => status === "absent" || status === "late",
  );
  const counts = {
    accepted: 0,
    previous: 0,
    unlinked: 0,
    failed: 0,
    expired: 0,
  };

  async function send(record: Notice) {
    const student = byId.get(record.student_id);
    if (!student?.guardian_line_id) {
      counts.unlinked++;
      return;
    }
    const key = {
      school_id: school.id,
      student_id: record.student_id,
      attendance_date: day,
      status: record.status,
      recipient: student.guardian_line_id,
    };
    try {
      const { error: insertError } = await db
        .from("school_attendance_deliveries")
        .upsert(key, {
          onConflict: "school_id,student_id,attendance_date,status,recipient",
          ignoreDuplicates: true,
        });
      if (insertError) throw insertError;
      const { data, error } = await db
        .from("school_attendance_deliveries")
        .select("retry_key,created_at,accepted_at")
        .match(key)
        .single();
      if (error) throw error;
      if (data.accepted_at) {
        counts.previous++;
        return;
      }
      // LINE's retry key expires after 24 hours. An ambiguous delivery must not be resent afterwards.
      if (Date.now() - Date.parse(data.created_at) >= 24 * 60 * 60 * 1000) {
        counts.expired++;
        return;
      }

      const response = await fetch("https://api.line.me/v2/bot/message/push", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "X-Line-Retry-Key": data.retry_key,
        },
        body: JSON.stringify({
          to: key.recipient,
          messages: [
            {
              type: "text",
              text: `${school.name}\n${student.name} · ${attendanceStatus[record.status]}\nวันที่ ${day}\nกรุณาติดต่อครูประจำชั้นหากต้องการสอบถาม`,
            },
          ],
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (
        !response.ok &&
        !(
          response.status === 409 &&
          response.headers.has("x-line-accepted-request-id")
        )
      ) {
        counts.failed++;
        return;
      }
      const { error: updateError } = await db
        .from("school_attendance_deliveries")
        .update({ accepted_at: new Date().toISOString() })
        .match(key);
      if (updateError) throw updateError;
      counts.accepted++;
    } catch {
      counts.failed++;
    }
  }

  for (let index = 0; index < notices.length; index += 12) {
    await Promise.all(notices.slice(index, index + 12).map(send));
  }
  return counts;
}
