import { distributor, greetingLine, lineId, shopLocation, shopPhone } from "@/lib/procurement";

export default function SellerDetails() {
  const phone = process.env.SCHOOL_SELLER_PHONE?.trim();
  const contact = phone && /^\+?[0-9 ()-]{8,24}$/.test(phone)
    ? { label: phone, href: `tel:${phone.replace(/[^+0-9]/g, "")}` }
    : shopPhone;
  const registration = process.env.SCHOOL_SELLER_REGISTRATION?.trim();
  return (
    <address className="seller-details">
      <strong>ผู้จัดจำหน่ายและประสานเอกสารจัดซื้อ · {distributor}</strong>
      <span>{shopLocation} · พัฒนาโดย WORAMET AI LAB</span>
      <a href={contact.href}>โทร {contact.label}</a>
      {registration && <span>ทะเบียนร้านค้า {registration}</span>}
      <a href={greetingLine}>LINE OA {lineId}</a>
      <span>สอบถามเอกสารสำหรับการจัดซื้อวิธีเฉพาะเจาะจง</span>
    </address>
  );
}
