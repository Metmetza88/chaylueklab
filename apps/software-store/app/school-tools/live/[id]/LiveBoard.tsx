"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  matchSummary,
  sportRanking,
  uuid,
  type SportBoard,
} from "@/lib/school-tools/shared";
import styles from "../../tools.module.css";

export default function LiveBoard({
  initial,
  id,
}: {
  initial: SportBoard;
  id: string;
}) {
  const [board, setBoard] = useState(initial);
  const boardRef = useRef<HTMLDivElement>(null);
  const [screenNotice, setScreenNotice] = useState("");

  async function toggleScreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await boardRef.current?.requestFullscreen();
      setScreenNotice("");
    } catch {
      setScreenNotice("เบราว์เซอร์นี้ไม่รองรับโหมดเต็มจอ");
    }
  }
  const [status, setStatus] = useState<"ok" | "paused" | "hidden">("ok");

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const abort = new AbortController();
    async function update() {
      try {
        const res = await fetch(`/api/school-tools/live/${id}`, {
          cache: "no-store",
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8000)]),
        });
        if (!res.ok) {
          setStatus(res.status === 404 ? "hidden" : "paused");
          if (res.status === 404) return;
        } else {
          setBoard(await res.json());
          setStatus("ok");
        }
      } catch {
        if (!abort.signal.aborted) setStatus("paused");
      }
      if (!abort.signal.aborted) timer = setTimeout(update, 4000);
    }
    timer = setTimeout(update, 4000);
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [id]);

  if (status === "hidden")
    return <p role="status">งานนี้ปิดลิงก์สาธารณะแล้ว</p>;

  return (
    <div ref={boardRef} className={`${styles.page} ${styles.live}`}>
      <header className={styles.header}>
        <h1>{board.title}</h1>
        <p>
          {board.event_date} ·{" "}
          {board.closed ? "สรุปผลการแข่งขัน" : "ตารางแข่งและคะแนนสด"}
        </p>
        <button type="button" className="btn ghost" onClick={toggleScreen}>
          สลับโหมดจอคะแนนเต็มจอ
        </button>
        {screenNotice && <p role="status">{screenNotice}</p>}
        {status === "paused" && (
          <p role="status">เชื่อมต่อขัดข้อง กำลังลองอัปเดตคะแนนอีกครั้ง</p>
        )}
      </header>
      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>อันดับคณะสี</h2>
          <p>
            แข่งแบบคู่ ชนะ 3 คะแนนและเสมอ 1 คะแนน ·
            กิจกรรมใช้คะแนนที่กรรมการบันทึก
          </p>
          <ol className={styles.list}>
            {sportRanking(board).map(({ name, points, rank }) => (
              <li className={styles.rank} key={name}>
                <span>
                  {rank}. {name}
                </span>
                <strong>{points} คะแนน</strong>
              </li>
            ))}
          </ol>
        </section>
        <section className={styles.card}>
          <h2>ตารางการแข่งขัน</h2>
          {!board.matches.length && <p>ยังไม่มีรายการแข่งขัน</p>}
          <ul className={styles.list}>
            {board.matches.map((match) => (
              <li key={match.id}>
                <strong>{match.title}</strong>
                <div>
                  {match.starts_at.slice(0, 5)} น. · {match.field}
                </div>
                <div>{matchSummary(match, board.teams)}</div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {board.closed && <CertificateDownload eventId={id} />}
    </div>
  );
}

function CertificateDownload({ eventId }: { eventId: string }) {
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    function applyCode() {
      const value = new URLSearchParams(window.location.hash.slice(1)).get(
        "certificate",
      );
      if (uuid.safeParse(value).success) setCode(value ?? "");
    }
    window.addEventListener("hashchange", applyCode);
    const initial = setTimeout(applyCode, 0);
    return () => {
      clearTimeout(initial);
      window.removeEventListener("hashchange", applyCode);
    };
  }, []);

  async function download(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!uuid.safeParse(code.trim()).success) {
      setNotice("กรุณาตรวจรหัสดาวน์โหลดกับครูผู้จัดงาน");
      return;
    }
    setPending(true);
    setNotice("");
    try {
      const res = await fetch(
        `/api/school-tools/certificate/${code.trim()}?event=${eventId}`,
        { cache: "no-store" },
      );
      if (res.status === 404) {
        setNotice("ไม่พบเกียรติบัตรของงานนี้ กรุณาตรวจรหัสกับครูผู้จัดงาน");
        return;
      }
      if (!res.ok) throw new Error("download");
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "certificate.pdf";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setNotice("ดาวน์โหลดไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={styles.card}>
      <h2>ดาวน์โหลดเกียรติบัตร</h2>
      <form className="stack" onSubmit={download}>
        <label>
          รหัสจากครูผู้จัดงาน
          <input
            required
            maxLength={36}
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </label>
        <button className="btn" disabled={pending}>
          {pending ? "กำลังโหลด…" : "ดาวน์โหลดเกียรติบัตร PDF"}
        </button>
      </form>
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
