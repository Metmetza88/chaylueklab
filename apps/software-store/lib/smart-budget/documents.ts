export const procurementDraftNames = {
  approval: "ร่างบันทึกขออนุมัติจัดซื้อ",
  quotation: "ร่างใบเสนอราคา",
  inspection: "ร่างใบตรวจรับพัสดุ",
};

export type ProcurementDraft = keyof typeof procurementDraftNames;
