import { initial, carriers, day, type Receipt, type Branch } from "./domain";
export const demoUser = "00000000-0000-4000-8000-000000000001";
export function seed() {
  const s = initial();
  s.grants.push({ branch: "*", role: "Super Admin", user: demoUser });
  const at = (ago: number) =>
    new Date(Date.now() - ago * 86400000).toISOString();
  const b: Branch = {
    name: "J&T Home ซอยโรงพยาบาลสตึก",
    code: "STK-01",
    active: true,
    until: day(Date.now() + 20 * 86400000),
    plan: "Pro",
    contract: "",
    equipment: "",
    setup: 0,
    flags: [],
    tickets: [],
    entries: [],
    products: [
      { name: "กล่องพัสดุ A", sku: "BOX-A", qty: 64, cost: 600, price: 1200 },
      { name: "กล่องพัสดุ B", sku: "BOX-B", qty: 48, cost: 900, price: 1800 },
      { name: "ซองกันกระแทก", sku: "BAG", qty: 30, cost: 300, price: 800 },
      { name: "เทปใส 2 นิ้ว", sku: "TAPE", qty: 12, cost: 1600, price: 2900 },
    ],
    sales: [],
    shifts: [],
  };
  for (let d = 0; d < 14; d++) {
    const id = crypto.randomUUID();
    const n = [48, 37, 52, 29, 35, 22, 26, 14, 24, 21, 20, 10, 22, 12][d];
    const end = at(d);
    for (let i = 0; i < n; i++) {
      const carrier = carriers[[0, 1, 0, 2, 3, 1, 0, 4, 0, 2, 1, 0][i % 12]];
      const fee = (50 + ((i * 17 + d) % 9) * 10) * 100;
      const time = new Date(
        Math.max(
          +new Date(day(end) + "T00:00:00+07:00"),
          +new Date(end) - i * 420000,
        ),
      ).toISOString();
      const r: Receipt = {
        id: crypto.randomUUID(),
        shift: id,
        at: time,
        kind: "sale",
        items: [],
        packing: 1000,
        total: fee + 1000,
        cost: fee - 2000,
        discount: 0,
        tender: fee + 1000,
        parcel: {
          sender: "ผู้ส่งทดลอง " + (i + 1),
          receiver: "ผู้รับทดลอง " + (i + 1),
          address: "DEMO",
          senderAddress: "DEMO",
          phone: "0000000000",
          senderPhone: "0000000000",
          tracking: "",
          carrier,
          weight: 1.2,
          width: 10,
          height: 20,
          length: 15,
          fee,
          cost: fee - 2000,
          cod: i % 6 === 0 ? 35000 : 0,
        },
        settled: d > 0 && i % 6 === 0 ? "DEMO" : undefined,
      };
      b.sales.push(r);
    }
    const money = b.sales
      .filter((r) => r.shift === id)
      .reduce((n, r) => n + r.total, 0);
    b.shifts.push({
      id,
      start: day(end) + "T00:00:00+07:00",
      opening: 0,
      end,
      expected: money,
      closing: money,
    });
  }
  s.branches.push(b);
  return s;
}
