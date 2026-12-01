import { notFound } from "next/navigation";
import { liveSport } from "@/lib/school-tools/server";
import LiveBoard from "./LiveBoard";

export default async function LiveSport({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const board = await liveSport(id);
  if (!board) notFound();
  return <LiveBoard initial={board} id={id} />;
}
