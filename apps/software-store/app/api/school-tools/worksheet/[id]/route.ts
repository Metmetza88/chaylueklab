import { privateHeaders } from "@/lib/http";
import { makePdf } from "@/lib/pdf";
import { readLesson } from "@/lib/school-tools/server";

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const lesson = await readLesson(id);
  if (!lesson?.worksheet)
    return new Response(null, { status: 404, headers: privateHeaders });
  const pdf = await makePdf(lesson.title, [lesson.worksheet]);
  return new Response(new Uint8Array(pdf), {
    headers: {
      ...privateHeaders,
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="worksheet.pdf"',
    },
  });
}
