import { day } from "./domain";
import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Field, useShop, type Locale } from "./ui";
export const localStore =
  import.meta.env.VITE_MODE === "shop" &&
  import.meta.env.VITE_STORE_INSTALL === "1";

export function Activation({ t, first }: { t: Locale; first: boolean }) {
  return (
    <>
      {first && (
        <Field
          label={t("ชื่อร้าน", "Store name")}
          name="name"
          value="J&T Home ซอยโรงพยาบาลสตึก"
        />
      )}
      {first && (
        <Field
          name="until"
          mode="date"
          label={t("วันสิ้นสุดสิทธิ์สาขา (แก้ไขได้)", "Branch expiry (editable)")}
          value={day(Date.now() + 365 * 86400000)}
        />
      )}
      <p>
        {first
          ? t(
              "ใช้รหัสในไฟล์ private/FIRST-LOGIN.txt ที่สร้างบนเครื่องร้าน",
              "Use private/FIRST-LOGIN.txt on this PC.",
            )
          : t(
              "ขอรหัสที่ใช้ได้ 15 นาทีจากผู้ดูแลสาขา",
              "Request a 15-minute code from the administrator.",
            )}
      </p>
      <Field
        label={
          first
            ? t("รหัสเปิดร้านครั้งแรก", "Activation code")
            : t("รหัสเชิญ", "Invitation code")
        }
        mode="password"
        name="code"
      />
      <small>
        {t(
          "ตั้งรหัสผ่านอย่างน้อย 12 ตัวอักษร ไม่เกิน 72 ไบต์",
          "Use at least 12 characters and at most 72 bytes.",
        )}
      </small>
    </>
  );
}
export function Invite() {
  const { t, b, invite } = useShop();
  const [token, set] = useState("");
  const [waiting, busy] = useState(false);
  const [failed, fail] = useState(false);
  if (!invite) return null;
  return (
    <section className="invitation">
      <h3>
        {t("เชิญพนักงาน", "Invite a team member")} · {b.code}
      </h3>
      <p>
        {t(
          "ให้พนักงานตั้งรหัสผ่านเองผ่านเมนู ใช้รหัสเชิญ ที่หน้าเข้าสู่ระบบ",
          "Staff choose their own password using Redeem code on the login screen.",
        )}
      </p>
      <form
        className="flex"
        onSubmit={async (e) => {
          e.preventDefault();
          const role = String(new FormData(e.currentTarget).get("role"));
          busy(true);
          fail(false);
          set("");
          try {
            set(await invite(role));
          } catch {
            fail(true);
          } finally {
            busy(false);
          }
        }}
      >
        <select aria-label="Invite role" name="role">
          {["Staff", "Accountant", "Manager", "Owner"].map((role) => (
            <option key={role}>{role}</option>
          ))}
        </select>
        <button disabled={waiting}>
          <KeyRound />
          {t("สร้างรหัสเชิญ", "Create invitation")}
        </button>
      </form>
      {failed && (
        <p role="alert">
          {t(
            "ออกคำเชิญไม่ได้ โปรดตรวจสิทธิ์",
            "Could not issue invitation. Check permissions.",
          )}
        </p>
      )}
      {token && (
        <div className="notice">
          <p>
            {t(
              "ใช้ได้ครั้งเดียวใน 15 นาที ส่งให้ผู้รับโดยตรง",
              "Single use within 15 minutes. Share privately.",
            )}
          </p>
          <code>{token}</code>{" "}
          <button onClick={() => set("")}>{t("ซ่อน", "Hide")}</button>
        </div>
      )}
    </section>
  );
}
