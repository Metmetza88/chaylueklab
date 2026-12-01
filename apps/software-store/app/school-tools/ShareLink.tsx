"use client";

import { useState } from "react";
import styles from "./tools.module.css";

export default function ShareLink({
  path,
  qr = false,
}: {
  path: string;
  qr?: boolean;
}) {
  const [url, setUrl] = useState("");
  const [image, setImage] = useState("");
  const [notice, setNotice] = useState("");

  async function show() {
    const address = new URL(path, window.location.origin).href;
    setUrl(address);
    if (qr) {
      try {
        const QRCode = await import("qrcode");
        setImage(await QRCode.toDataURL(address, { width: 220, margin: 3 }));
      } catch {
        setNotice("คัดลอกลิงก์จากช่องด้านล่าง");
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(address);
      setNotice("คัดลอกลิงก์แล้ว");
    } catch {
      setNotice("คัดลอกลิงก์จากช่องด้านล่าง");
    }
  }
  return (
    <div className={styles.share}>
      <div className={styles.row}>
        <a href={path} target="_blank" rel="noreferrer">
          เปิดหน้า
        </a>
        <button type="button" className="btn ghost" onClick={show}>
          {qr ? "แสดง QR และลิงก์" : "คัดลอกลิงก์"}
        </button>
      </div>
      {url && (
        <input
          aria-label="ลิงก์สำหรับแชร์"
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
      {image && (
        <>
          {/* QR is generated locally with the current origin. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image}
            width={220}
            height={220}
            alt="QR สำหรับเปิดใบงานหรือแบบทดสอบ"
          />
          <a href={image} download="worksheet-qr.png">
            ดาวน์โหลด QR
          </a>
        </>
      )}
      {notice && <small role="status">{notice}</small>}
    </div>
  );
}
