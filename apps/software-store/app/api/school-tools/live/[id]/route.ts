import { privateHeaders } from "@/lib/http";
import { liveSport } from "@/lib/school-tools/server";

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const board = await liveSport(id);
  if (!board)
    return new Response(null, { status: 404, headers: privateHeaders });
  return Response.json(board, { headers: privateHeaders });
}
