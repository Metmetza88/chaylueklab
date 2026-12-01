import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createAdmin } from "@/lib/supabase/server";
import { configured } from "@/lib/env";
import { schoolStaff } from "@/lib/school";
import { getViewer } from "@/lib/shop";
import {
  questionsSchema,
  sampleLesson,
  toolRoles,
  uuid,
  type Match,
  type SportBoard,
} from "./shared";

export const schoolToolsReady = () =>
  configured() && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

export const toolsStaff = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) throw new Error("FORBIDDEN");
  return schoolStaff(slug, toolRoles);
});

export async function toolsPageStaff(slug: string, suffix = "") {
  if (!schoolToolsReady()) notFound();
  const { user } = await getViewer();
  if (!user)
    redirect(
      "/login?next=" + encodeURIComponent(`/school-tools/${slug}${suffix}`),
    );
  try {
    return await toolsStaff(slug);
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") notFound();
    throw error;
  }
}

const matchFields =
  "id,title,starts_at,field,format,home,away,home_score,away_score,points_awarded";

export async function readMatches(eventId: string) {
  const { data, error } = await createAdmin()
    .from("school_sport_matches")
    .select(matchFields)
    .eq("event_id", eventId)
    .order("starts_at")
    .order("id");
  if (error) throw error;
  return data as Match[];
}

export async function liveSport(id: string): Promise<SportBoard | null> {
  if (!schoolToolsReady() || !uuid.safeParse(id).success) return null;
  const { data, error } = await createAdmin()
    .from("school_sport_events")
    .select(
      `title,event_date,teams,closed,matches:school_sport_matches(${matchFields})`,
    )
    .eq("id", id)
    .eq("published", true)
    .order("starts_at", { referencedTable: "matches" })
    .order("id", { referencedTable: "matches" })
    .maybeSingle();
  if (error) throw error;
  return data as unknown as SportBoard | null;
}

export async function readLesson(id: string) {
  if (id === "sample") return sampleLesson;
  if (!schoolToolsReady() || !uuid.safeParse(id).success) return null;
  const { data, error } = await createAdmin()
    .from("school_learning_materials")
    .select("title,worksheet,media_url,questions")
    .eq("id", id)
    .eq("published", true)
    .maybeSingle();
  if (error) throw error;
  return data && { ...data, questions: questionsSchema.parse(data.questions) };
}

export function schoolLineToken(slug: string): string | undefined {
  try {
    const tokens = JSON.parse(process.env.SCHOOL_LINE_CHANNEL_TOKENS ?? "{}");
    const token =
      tokens && Object.hasOwn(tokens, slug) ? tokens[slug] : undefined;
    return typeof token === "string" && token.trim() ? token.trim() : undefined;
  } catch {
    return undefined;
  }
}
