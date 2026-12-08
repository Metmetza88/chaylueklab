"use client";

import { downloadCsv } from "@/lib/csv";
import {
  attendancePercent,
  attendanceStatus,
  type AttendanceStatus,
  type AttendanceSummary,
} from "@/lib/school-tools/shared";
import styles from "../../tools.module.css";

const keys = Object.keys(attendanceStatus) as AttendanceStatus[];
const headers = [
  "รหัส",
  "ชื่อ",
  ...keys.map((key) => attendanceStatus[key]),
  "ร้อยละการมาเรียน",
];

export default function AttendanceReport({
  report,
  from,
  to,
}: {
  report: AttendanceSummary[];
  from: string;
  to: string;
}) {
  return (
    <>
      <p>
        นับเฉพาะวันที่มีการบันทึกสถานะ
        ใช้จำนวนวันที่มาและมาสายหารด้วยจำนวนวันที่บันทึกทั้งหมด รวมวันลา
      </p>
      <div
        className={styles.table}
        tabIndex={0}
        role="region"
        aria-label="ตารางสรุปการมาเรียน"
      >
        <table>
          <thead>
            <tr>
              {headers.map((header) => (
                <th key={header} scope="col">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.map((row) => (
              <tr key={row.id}>
                <td>{row.code}</td>
                <th scope="row">{row.name}</th>
                {keys.map((key) => (
                  <td key={key}>{row[key]}</td>
                ))}
                <td>{attendancePercent(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        className="btn ghost"
        onClick={() =>
          downloadCsv(`attendance-${from}-${to}.csv`, [
            headers,
            ...report.map((row) => [
              row.code,
              row.name,
              ...keys.map((key) => row[key]),
              attendancePercent(row),
            ]),
          ])
        }
      >
        ดาวน์โหลดรายงาน CSV
      </button>
    </>
  );
}
