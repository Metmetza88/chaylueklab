// Returned as drafts for owner review. No LINE credentials or sending code.
export const lineAccount = "@699pewdz";
export const menu = [
  "tracking",
  "intake",
  "quote",
  "apply",
  "support",
  "agent",
].map((action, i) => ({
  bounds: {
    x: [0, 833, 1666][i % 3],
    y: i < 3 ? 0 : 843,
    width: i % 3 === 2 ? 834 : 833,
    height: 843,
  },
  action: { type: "postback", data: "express=" + action },
}));
export function flex(
  event: "tracking" | "intake" | "status",
  reference: string,
  evidence?: string,
) {
  if (!reference.trim() || (event === "status" && !evidence?.trim()))
    throw Error("Missing evidence");
  const title = {
    tracking: "เลขติดตามพัสดุ",
    intake: "รายการรับพัสดุ",
    status: "ข้อมูลจากผู้ให้บริการขนส่ง",
  }[event];
  return {
    type: "flex",
    altText: title,
    contents: {
      type: "bubble",
      body: {
        type: "box",
        layout: "vertical",
        contents: [title, reference, ...(evidence ? [evidence] : [])].map(
          (text) => ({ type: "text", wrap: true, text }),
        ),
      },
    },
  };
}
