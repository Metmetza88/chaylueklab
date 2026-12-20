// Synthetic test areas only. Dimension units are cm. SHIPPOP converts kg to g.
export const stuek = {
  district: "สตึก",
  state: "สตึก",
  province: "บุรีรัมย์",
  postcode: "31150",
};
export const destinations = [
  {
    district: "ถนนพญาไท",
    state: "ราชเทวี",
    province: "กรุงเทพมหานคร",
    postcode: "10400",
  },
  {
    district: "ศรีภูมิ",
    state: "เมืองเชียงใหม่",
    province: "เชียงใหม่",
    postcode: "50000",
  },
  { district: "หาดใหญ่", state: "หาดใหญ่", province: "สงขลา", postcode: "90110" },
];
export const weights = [0.5, 1, 3];
export const testParcels = destinations.flatMap((to) =>
  weights.map((weight) => ({
    from: stuek,
    to,
    weight,
    width: 15,
    length: 20,
    height: 10,
    cod: 0,
  })),
);
export const preferred = [
  { label: "J&T", codes: ["JNTP", "JNTD"] },
  { label: "Flash", codes: ["FLE", "FLEDS"] },
  { label: "EMS", codes: ["EMST"] },
];
// Each carrier contributes its lowest eligible service. Absence is never zero.
export function bestByCarrier<T extends { code: string }>(
  rows: T[],
  amount: (row: T) => number,
) {
  return preferred.map(
    ({ codes }) =>
      rows
        .filter((r) => codes.includes(r.code) && amount(r) > 0)
        .sort(
          (a, b) => amount(a) - amount(b) || a.code.localeCompare(b.code),
        )[0] as T | undefined,
  );
}
