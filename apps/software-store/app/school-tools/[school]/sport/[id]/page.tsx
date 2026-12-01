import Link from "next/link";
import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import CertificateListExport from "./CertificateListExport";
import { readMatches, toolsPageStaff } from "@/lib/school-tools/server";
import { matchSummary, uuid, type SportEvent } from "@/lib/school-tools/shared";
import { editSport } from "../../../actions";
import ShareLink from "../../../ShareLink";
import styles from "../../../tools.module.css";

export default async function SportAdmin({
  params,
}: {
  params: Promise<{ school: string; id: string }>;
}) {
  const { school, id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { db, site } = await toolsPageStaff(school, `/sport/${id}`);
  const { data, error } = await db
    .from("school_sport_events")
    .select("*")
    .eq("id", id)
    .eq("school_id", site.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();
  const event = data as SportEvent;
  const [matches, certificates] = await Promise.all([
    readMatches(id),
    db
      .from("school_sport_certificates")
      .select("id,recipient,award")
      .eq("event_id", id)
      .order("recipient"),
  ]);
  if (certificates.error) throw certificates.error;
  const action = editSport.bind(null, school, id);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href={`/school-tools/${school}`}>{site.name}</Link>
        <h1>{event.title}</h1>
        <p>
          {event.event_date} · {event.closed ? "ปิดรับผลแล้ว" : "เปิดรับผล"}
        </p>
        <div className={styles.row}>
          <ActionForm
            action={action.bind(
              null,
              event.published ? "unpublish" : "publish",
            )}
            label={event.published ? "ปิดลิงก์สาธารณะ" : "เผยแพร่ตารางและคะแนน"}
          />
          {event.published && <ShareLink path={`/school-tools/live/${id}`} />}
        </div>
      </header>
      <section className={styles.card}>
        <h2>ตารางแข่งและผลรายสนาม</h2>
        {!matches.length && <p>ยังไม่มีรายการแข่งขัน</p>}
        <ul className={styles.list}>
          {matches.map((match) => (
            <li key={match.id}>
              <h3>
                {match.starts_at.slice(0, 5)} · {match.title} · {match.field}
              </h3>
              {event.closed ? (
                <p>{matchSummary(match, event.teams)}</p>
              ) : (
                <ActionForm
                  action={action.bind(
                    null,
                    match.format === "match" ? "score" : "points",
                  )}
                  label="บันทึกผล"
                >
                  <input type="hidden" name="matchId" value={match.id} />
                  <div
                    className={styles.fields}
                    key={JSON.stringify([
                      match.home_score,
                      match.away_score,
                      match.points_awarded,
                    ])}
                  >
                    {(match.format === "match"
                      ? [
                          {
                            name: "home_score",
                            team: event.teams[match.home!],
                            value: match.home_score,
                          },
                          {
                            name: "away_score",
                            team: event.teams[match.away!],
                            value: match.away_score,
                          },
                        ]
                      : event.teams.map((team, i) => ({
                          name: `points-${i}`,
                          team,
                          value: match.points_awarded?.[i],
                        }))
                    ).map(({ name, team, value }) => (
                      <label key={name}>
                        คะแนน{team}
                        <input
                          name={name}
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={999}
                          required
                          defaultValue={value ?? ""}
                        />
                      </label>
                    ))}
                  </div>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      </section>
      {!event.closed && (
        <div className={styles.grid}>
          <section className={styles.card}>
            <h2>เพิ่มรายการแข่งขัน</h2>
            {(["match", "activity"] as const).map((type) => (
              <details key={type}>
                <summary>
                  {type === "match"
                    ? "แข่งแบบคู่"
                    : "วิ่งหรือกิจกรรมให้คะแนนทุกสี"}
                </summary>
                <ActionForm
                  action={action.bind(null, type)}
                  label="เพิ่มในตาราง"
                >
                  <label>
                    รายการ
                    <input name="title" maxLength={120} required />
                  </label>
                  <div className={styles.fields}>
                    <label>
                      เวลา
                      <input type="time" name="starts_at" required />
                    </label>
                    <label>
                      สนาม
                      <input name="field" maxLength={80} required />
                    </label>
                    {type === "match" &&
                      ["home", "away"].map((name, idx) => (
                        <label key={name}>
                          คณะสี {idx + 1}
                          <select name={name} defaultValue={idx}>
                            {event.teams.map((team, i) => (
                              <option key={team} value={i}>
                                {team}
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                  </div>
                </ActionForm>
              </details>
            ))}
          </section>
          <section className={styles.card}>
            <h2>ปิดงานและออกเกียรติบัตร</h2>
            <p>ตรวจผลทุกสนามก่อนปิดงาน เมื่อปิดแล้วจะแก้คะแนนไม่ได้</p>
            <ActionForm
              action={action.bind(null, "close")}
              label="ยืนยันปิดรับผล"
            />
          </section>
        </div>
      )}
      {event.closed && (
        <section className={styles.card}>
          <h2>เกียรติบัตร</h2>
          {event.published ? (
            <ActionForm
              action={action.bind(null, "certificate")}
              label="ออกเกียรติบัตร"
            >
              <div className={styles.fields}>
                <label>
                  ชื่อผู้รับ (บรรทัดละคน)
                  <textarea
                    name="recipient"
                    maxLength={24_200}
                    rows={4}
                    required
                  />
                </label>
                <label>
                  รางวัลหรือบทบาท
                  <input name="award" maxLength={120} required />
                </label>
              </div>
            </ActionForm>
          ) : (
            <p>เผยแพร่หน้างานเพื่อให้ผู้รับดาวน์โหลดเกียรติบัตรได้</p>
          )}
          {event.published && certificates.data?.length > 0 && (
            <CertificateListExport
              eventId={id}
              certificates={certificates.data}
            />
          )}
          <ul className={styles.list}>
            {(certificates.data ?? []).map((certificate) => (
              <li key={certificate.id}>
                <strong>{certificate.recipient}</strong> · {certificate.award}
                <p>
                  รหัสดาวน์โหลด <code>{certificate.id}</code>
                </p>
                {event.published && (
                  <ShareLink
                    path={`/school-tools/live/${id}#certificate=${certificate.id}`}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
