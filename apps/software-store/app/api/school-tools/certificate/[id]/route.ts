import { privateHeaders } from "@/lib/http";
import { makePdf } from "@/lib/pdf";
import { schoolToolsReady } from "@/lib/school-tools/server";
import { uuid } from "@/lib/school-tools/shared";
import { createAdmin } from "@/lib/supabase/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const event = new URL(request.url).searchParams.get("event");
  if (
    !schoolToolsReady() ||
    !uuid.safeParse(id).success ||
    !uuid.safeParse(event).success
  ) {
    return new Response(null, { status: 404, headers: privateHeaders });
  }
  const { data, error } = await createAdmin()
    .from("school_sport_certificates")
    .select(
      "recipient,award,school_sport_events!inner(title,event_date,school_sites!inner(name))",
    )
    .eq("id", id)
    .eq("event_id", event!)
    .eq("school_sport_events.published", true)
    .eq("school_sport_events.closed", true)
    .maybeSingle();
  if (error) throw error;
  if (!data)
    return new Response(null, { status: 404, headers: privateHeaders });
  const details = data.school_sport_events as unknown as {
    title: string;
    event_date: string;
    school_sites: { name: string };
  };
  const pdf = await makePdf("เกียรติบัตร", [
    details.school_sites.name,
    "ขอมอบเกียรติบัตรให้แก่",
    data.recipient,
    data.award,
    details.title,
    `วันที่ ${details.event_date}`,
    `เลขที่ ${id}`,
  ]);
  return new Response(new Uint8Array(pdf), {
    headers: {
      ...privateHeaders,
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="certificate.pdf"',
    },
  });
}
