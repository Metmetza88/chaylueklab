"use client";

import { useRef, useState, type FormEvent } from "react";
import { Download, RotateCcw, Share2, Trophy } from "lucide-react";
import Link from "next/link";
import MedalDemo from "./MedalDemo";
import { quoteHref, sportSlug } from "@/lib/marketplace";
import { downloadCsv } from "@/lib/csv";

const teams = [
  { name: "สีฟ้า", points: 25 },
  { name: "สีทอง", points: 20 },
  { name: "สีเขียว", points: 18 },
];
const matches = [
  { title: "ฟุตบอล · รอบชิงชนะเลิศ", time: "09:00", home: 0, away: 1 },
  { title: "วอลเลย์บอล · รอบจัดอันดับ", time: "11:15", home: 1, away: 2 },
  { title: "ฟุตซอล · รอบแบ่งกลุ่ม", time: "14:30", home: 2, away: 0 },
];
type Score = { home: number; away: number };
type ScoreDraft = Partial<Record<keyof Score, string>>;

export default function SportDemo() {
  const [results, setResults] = useState<Record<number, Score>>({});
  const [drafts, setDrafts] = useState<Record<number, ScoreDraft>>({});
  const [eventIndex, setEventIndex] = useState(0);
  const [notice, setNotice] = useState("");
  const [shareNotice, setShareNotice] = useState("");
  const [showShareText, setShowShareText] = useState(false);
  const matchPicker = useRef<HTMLSelectElement>(null);
  const sharing = useRef(false);
  const event = matches[eventIndex];
  const draft = drafts[eventIndex];
  const rankings = teams
    .map((team, index) => ({
      ...team,
      points: matches.reduce((points, match, indexInSchedule) => {
        const score = results[indexInSchedule];
        if (!score || (index !== match.home && index !== match.away))
          return points;
        if (score.home === score.away) return points + 1;
        return (
          points +
          (index === (score.home > score.away ? match.home : match.away)
            ? 3
            : 0)
        );
      }, team.points),
    }))
    .sort((a, b) => b.points - a.points);
  const completed = Object.keys(results).length;
  const summary = [
    "MET Sport · สรุปอันดับกีฬาสี (ข้อมูลตัวอย่าง)",
    `บันทึกผลแล้ว ${completed} / ${matches.length} คู่`,
    ...rankings.map(
      ({ name, points }, index) => `${index + 1}. ${name} — ${points} คะแนน`,
    ),
  ].join("\n");

  function selectMatch(index: number) {
    setEventIndex(index);
    setNotice("");
  }

  function editScore(side: keyof Score, value: string) {
    setDrafts((previous) => ({
      ...previous,
      [eventIndex]: { ...previous[eventIndex], [side]: value },
    }));
    setNotice("");
  }

  function record(submit: FormEvent<HTMLFormElement>) {
    submit.preventDefault();
    const data = new FormData(submit.currentTarget);
    const homeInput = data.get("home");
    const awayInput = data.get("away");
    if (!homeInput || !awayInput) return;
    const home = Number(homeInput);
    const away = Number(awayInput);
    if (
      [home, away].some(
        (score) => !Number.isInteger(score) || score < 0 || score > 99,
      )
    )
      return;
    setResults((previous) => ({ ...previous, [eventIndex]: { home, away } }));
    setShareNotice("");
    setNotice(
      `บันทึกผล ${teams[event.home].name} ${home}–${away} ${teams[event.away].name} แล้ว อันดับอัปเดตแล้ว`,
    );
  }

  async function shareRanking() {
    if (sharing.current) return;
    sharing.current = true;
    try {
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ text: summary });
          return;
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") return;
        }
      }
      try {
        await navigator.clipboard.writeText(summary);
        setShareNotice("คัดลอกสรุปอันดับแล้ว วางในแชท LINE ได้เลย");
      } catch {
        setShowShareText(true);
        setShareNotice("แตะช่องสรุปด้านล่างเพื่อเลือกและคัดลอกข้อความ");
      }
    } finally {
      sharing.current = false;
    }
  }

  return (
    <section className="section sport-demo">
      <div className="sport-demo-board">
        <header className="sport-demo-header">
          <Trophy size={30} aria-hidden="true" />
          <div>
            <span className="eyebrow">MET SPORT · INTERACTIVE DEMO</span>
            <h1>ศูนย์จัดการแข่งขันกีฬาสี</h1>
            <p>กรอกผลแข่งครั้งเดียว ระบบรวมคะแนนและจัดอันดับคณะสีให้ทันที</p>
            <p>เดโมใช้ข้อมูลสมมติ คะแนนตัวอย่างเริ่มใหม่เมื่อโหลดหน้าอีกครั้ง</p>
          </div>
        </header>
        <div className="sport-workspace">
          <div className="sport-panel sport-score-entry">
            <label className="sport-match-picker">
              <span>1. เลือกการแข่งขัน</span>
              <select
                ref={matchPicker}
                value={eventIndex}
                onChange={(change) => selectMatch(Number(change.target.value))}
              >
                {matches.map((match, index) => (
                  <option value={index} key={match.title}>
                    {match.time} น. · {match.title}
                  </option>
                ))}
              </select>
            </label>
            <h2>2. กรอกคะแนนทั้งสองสี</h2>
            <form className="sport-score-form" onSubmit={record}>
              <label>
                คะแนน{teams[event.home].name}
                <input
                  type="number"
                  inputMode="numeric"
                  name="home"
                  value={draft?.home ?? results[eventIndex]?.home ?? ""}
                  onChange={(change) => editScore("home", change.target.value)}
                  placeholder="เช่น 2"
                  required
                  min={0}
                  max={99}
                />
              </label>
              <label>
                คะแนน{teams[event.away].name}
                <input
                  type="number"
                  inputMode="numeric"
                  name="away"
                  value={draft?.away ?? results[eventIndex]?.away ?? ""}
                  onChange={(change) => editScore("away", change.target.value)}
                  placeholder="เช่น 1"
                  required
                  min={0}
                  max={99}
                />
              </label>
              <button className="btn" type="submit">
                บันทึกผลตัวอย่าง
              </button>
            </form>
            <p className="sport-status" role="status">
              {notice}
            </p>
          </div>
          <div className="sport-panel">
            <h2>3. ดูอันดับคณะสี</h2>
            <p className="sport-hint">
              มีคะแนนสะสมตั้งต้นให้ลองดูอันดับ ชนะเพิ่ม 3 คะแนน เสมอเพิ่มสีละ 1 คะแนน
            </p>
            <ol className="sport-rankings">
              {rankings.map(({ name, points }) => (
                <li key={name}>
                  <span>{name}</span>
                  <strong>{points} คะแนน</strong>
                </li>
              ))}
            </ol>
            <button className="btn ghost" type="button" onClick={shareRanking}>
              <Share2 size={17} aria-hidden="true" /> แชร์สรุปอันดับ
            </button>
            <p className="sport-status" role="status">
              {shareNotice}
            </p>
            {showShareText && (
              <label className="sport-share-text">
                ข้อความสรุปอันดับ
                <textarea
                  readOnly
                  rows={5}
                  value={summary}
                  onFocus={(focus) => focus.currentTarget.select()}
                />
              </label>
            )}
            <details className="sport-export">
              <summary>ส่งออกสำหรับ Excel / Numbers</summary>
              <p className="sport-hint">
                เปิดไฟล์ CSV ในแอปตารางคำนวณเพื่อกรองหรือทำรายงานต่อ
              </p>
              <button
                className="btn ghost"
                type="button"
                onClick={() =>
                  downloadCsv("met-sport-demo.csv", [
                    ["อันดับ", "คณะสี", "คะแนน"],
                    ...rankings.map(({ name, points }, index) => [
                      index + 1,
                      name,
                      points,
                    ]),
                  ])
                }
              >
                <Download size={16} aria-hidden="true" /> ดาวน์โหลดสรุป CSV
              </button>
            </details>
          </div>
        </div>
        <details className="sport-schedule">
          <summary>
            ตารางแข่งขัน · บันทึกผลแล้ว {completed} จาก {matches.length} คู่
          </summary>
          <div className="sport-matches">
            {matches.map((match, index) => (
              <button
                type="button"
                key={match.title}
                aria-pressed={eventIndex === index}
                onClick={() => {
                  selectMatch(index);
                  matchPicker.current?.focus();
                }}
              >
                <span>
                  <small>{match.time} น.</small>
                  <strong>{match.title}</strong>
                  <small>
                    {teams[match.home].name} พบ {teams[match.away].name}
                  </small>
                </span>
                <span>
                  {results[index]
                    ? `${results[index].home} : ${results[index].away}`
                    : "รอบันทึกผล"}
                </span>
              </button>
            ))}
          </div>
        </details>
      </div>

      <div className="market-links sport-demo-actions">
        <button
          type="button"
          onClick={() => {
            setResults({});
            setDrafts({});
            setEventIndex(0);
            setNotice("ล้างผลตัวอย่างแล้ว");
            setShareNotice("");
            setShowShareText(false);
          }}
        >
          <RotateCcw size={16} aria-hidden="true" /> ล้างผลตัวอย่าง
        </button>
        <Link className="market-primary" href={quoteHref(sportSlug)}>
          ขอใบเสนอราคา MET Sport
        </Link>
      </div>
      <MedalDemo />
    </section>
  );
}
