import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { catalog, shopCatalog } from "@/lib/smart-budget/catalog";
import SmartBudget from "./SmartBudget";

export const metadata: Metadata = {
  title: "จัดชุดสินค้าตามงบและขอใบเสนอราคา",
  description:
    "เลือกงบและหมวดสินค้า จัดชุดสำหรับโรงเรียน แล้วพิมพ์ใบเสนอราคาเบื้องต้นได้ใน 3 ขั้นตอน",
};

export default async function BudgetPage({
  searchParams,
}: {
  searchParams: Promise<{ catalog?: string }>;
}) {
  const referencePrices = (await searchParams).catalog === "shop";
  if (process.env.APP_VARIANT === "school" && !referencePrices) notFound();
  const selected = referencePrices ? shopCatalog : catalog;
  return (
    <SmartBudget
      key={selected.revision}
      catalog={selected}
      referencePrices={referencePrices}
    />
  );
}
