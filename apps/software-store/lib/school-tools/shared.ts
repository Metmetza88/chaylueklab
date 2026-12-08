import { z } from "zod";

export const toolRoles = ["owner", "officer"];
export const uuid = z.uuid();
export const date = z.iso.date();
export const text = (max: number) => z.string().trim().min(1).max(max);

export type SportEvent = {
  id: string;
  title: string;
  event_date: string;
  teams: string[];
  published: boolean;
  closed: boolean;
};

export type Match = {
  id: string;
  title: string;
  starts_at: string;
  field: string;
  format: "match" | "points";
  home: number | null;
  away: number | null;
  points_awarded: number[] | null;
  home_score: number | null;
  away_score: number | null;
};

export type SportBoard = {
  title: string;
  event_date: string;
  teams: string[];
  closed: boolean;
  matches: Match[];
};

export function sportRanking({ teams, matches }: SportBoard) {
  const score = teams.map(() => 0);
  for (const match of matches) {
    const { home, away, home_score, away_score } = match;
    if (match.points_awarded) {
      match.points_awarded.forEach((points, index) => {
        score[index] += points;
      });
      continue;
    }
    if (
      home === null ||
      away === null ||
      home_score === null ||
      away_score === null
    )
      continue;
    if (home_score === away_score) {
      score[home] += 1;
      score[away] += 1;
    } else {
      score[home_score > away_score ? home : away] += 3;
    }
  }
  return teams
    .map((name, index) => ({ name, points: score[index] }))
    .sort((a, b) => b.points - a.points)
    .map((team, index, ordered) => ({
      ...team,
      rank: ordered.findIndex(({ points }) => points === team.points) + 1,
    }));
}

export function matchSummary(match: Match, teams: string[]) {
  if (match.format === "points") {
    return match.points_awarded
      ? match.points_awarded
          .map((points, index) => `${teams[index]} ${points} คะแนน`)
          .join(" · ")
      : "รอบันทึกคะแนนคณะสี";
  }
  const [home, away] = [teams[match.home!], teams[match.away!]];
  return `${home} พบ ${away} · ${match.home_score === null ? "รอผล" : `${match.home_score} : ${match.away_score}`}`;
}

export const attendanceStatus = {
  present: "มาเรียน",
  late: "มาสาย",
  excused: "ลา",
  absent: "ขาด",
} as const;
export const statusSchema = z.enum(["present", "late", "excused", "absent"]);
export type AttendanceStatus = z.infer<typeof statusSchema>;
export type AttendanceSummary = Record<AttendanceStatus, number> & {
  id: string;
  code: string;
  name: string;
};

export function attendancePercent(summary: AttendanceSummary) {
  const attended = summary.present + summary.late;
  const recorded = attended + summary.excused + summary.absent;
  return recorded ? ((attended * 100) / recorded).toFixed(1) + "%" : "—";
}

export const questionSchema = z.object({
  prompt: text(240),
  options: z.tuple([text(120), text(120), text(120), text(120)]),
  answer: z.number().int().min(0).max(3),
});
export const questionsSchema = z.array(questionSchema).max(20);
export type PublicQuestion = Omit<z.infer<typeof questionSchema>, "answer">;

export const mediaUrl = z
  .url({ protocol: /^https$/ })
  .max(500)
  .refine((value) => {
    const url = new URL(value);
    return !url.username && !url.password;
  });

export const sampleLesson = {
  title: "ใบงานคณิตศาสตร์ · การคูณ",
  worksheet:
    "การคูณคือการบวกจำนวนเท่า ๆ กัน เช่น 3 × 4 = 4 + 4 + 4 = 12\n\nลองเขียน 2 × 5 เป็นการบวกในสมุด แล้วทำแบบทดสอบด้านล่าง",
  media_url: null,
  questions: [
    {
      prompt: "3 × 4 มีค่าเท่าไร",
      options: ["7", "10", "12", "14"],
      answer: 2,
    },
    {
      prompt: "5 + 5 + 5 เขียนเป็นการคูณได้อย่างไร",
      options: ["3 × 5", "5 × 5", "3 × 3", "2 × 5"],
      answer: 0,
    },
  ] as z.infer<typeof questionSchema>[],
};
