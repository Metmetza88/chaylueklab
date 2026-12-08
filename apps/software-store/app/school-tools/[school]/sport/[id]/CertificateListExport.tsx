"use client";

import { downloadCsv } from "@/lib/csv";

export default function CertificateListExport({
  eventId,
  certificates,
}: {
  eventId: string;
  certificates: { id: string; recipient: string; award: string }[];
}) {
  return (
    <button
      type="button"
      className="btn ghost"
      onClick={() => {
        const url = new URL(
          `/school-tools/live/${eventId}`,
          window.location.origin,
        );
        downloadCsv("certificate-links.csv", [
          ["ชื่อผู้รับ", "รางวัล", "ลิงก์ส่วนบุคคล"],
          ...certificates.map(({ id, recipient, award }) => {
            url.hash = `certificate=${id}`;
            return [recipient, award, url.href];
          }),
        ]);
      }}
    >
      ดาวน์โหลดรายการลิงก์เกียรติบัตร CSV
    </button>
  );
}
