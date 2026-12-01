import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { catalog } from "@/lib/smart-budget/catalog";
import SmartBudget from "./SmartBudget";

export const metadata: Metadata = {
  title: "จัดชุดสินค้าตามงบและขอใบเสนอราคา",
  description:
    "เลือกงบและหมวดสินค้า จัดชุดสำหรับโรงเรียน แล้วพิมพ์ใบเสนอราคาเบื้องต้นได้ใน 3 ขั้นตอน",
};

export default function BudgetPage() {
  if (process.env.APP_VARIANT === "school") notFound();
  return <SmartBudget catalog={catalog} />;
}
