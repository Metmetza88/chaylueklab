import { useState } from "react";
import { MapPin } from "lucide-react";
import {
  areasFor,
  blankArea,
  digits,
  formatArea,
  splitAddress,
  type Area,
} from "./postcode";
import { Card, useShop } from "./ui";
import notice from "./postal-license.txt?raw";

type Choice = Area & { zipcode: string };
export function AreaPicker({
  name,
  title,
  onArea,
  lookup = false,
  initial,
}: {
  initial?: string;
  name?: "address" | "senderAddress";
  title: string;
  onArea?: (area: Choice) => void;
  lookup?: boolean;
}) {
  const { t } = useShop();
  const preset = initial ? splitAddress(initial) : undefined;
  const [zip, setZip] = useState(preset?.zip ?? "");
  const [selected, setSelected] = useState<Area | undefined>(preset?.area);
  const [line, setLine] = useState(preset?.line ?? "");
  const [manual, setManual] = useState(false);
  const [filter, filterBy] = useState("");
  const matches = areasFor(zip);
  const complete = zip.length === 5;
  const active = complete && (manual || !matches.length);
  function choose(a: Area | undefined, z = zip) {
    setSelected(a);
    onArea?.({ ...(a ?? blankArea), zipcode: z });
  }
  function update(z: string, a?: Area) {
    setZip(z);
    setManual(false);
    filterBy("");
    const list = areasFor(z);
    choose(a ?? (list.length === 1 ? list[0] : undefined), z);
  }
  const address = [
    line.trim(),
    ...(selected ? [formatArea(selected), zip] : []),
  ]
    .join(" ")
    .trim();
  const typed = !!selected && Object.values(selected).every((x) => x.trim());
  const ready = !zip || (complete && typed);
  const invalid = !ready || address.length > 160 || !line.trim();
  const list = matches.filter((a) => formatArea(a).includes(filter.trim()));
  return (
    <div className="postal">
      <div className="fields">
        {name && (
          <label>
            {t("บ้านเลขที่ หมู่ ซอย ถนน", "House, village, street")}
            <input
              required
              name={name}
              value={line}
              maxLength={160}
              placeholder={t(
                "กรอกหรือวางที่อยู่พร้อมรหัส",
                "Type or paste a full address",
              )}
              onChange={(e) => {
                const raw = e.target.value;
                const pasted = splitAddress(raw);
                if (pasted) {
                  setLine(pasted.line);
                  update(pasted.zip, pasted.area);
                } else setLine(raw);
              }}
            />
          </label>
        )}
        <label>
          {t("รหัสไปรษณีย์", "Postcode")} · {title}
          <input
            inputMode="numeric"
            autoComplete="off"
            value={zip}
            placeholder="31150"
            aria-label={title + " " + t("รหัสไปรษณีย์", "postcode")}
            onChange={(e) =>
              update(digits(e.target.value).replace(/\D/g, "").slice(0, 5))
            }
          />
        </label>
      </div>
      {name && (
        <input
          type="hidden"
          name={name + "Full"}
          value={invalid ? "" : address}
        />
      )}
      {zip && !complete && (
        <small role="status">
          {t("กรอกรหัสให้ครบ 5 หลัก", "Enter all 5 digits")}
        </small>
      )}
      {complete && (
        <div className="area-box">
          {!active && selected && (
            <div className="flex">
              <strong role="status">
                <MapPin /> {formatArea(selected)} {zip}
              </strong>
              {matches.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    filterBy("");
                    choose(undefined);
                  }}
                >
                  {t("เปลี่ยนพื้นที่", "Change area")}
                </button>
              )}
            </div>
          )}
          {!active && !selected && (
            <>
              <div role="status">
                <b>
                  {[...new Set(matches.map((x) => x.province))].join(" / ")}
                </b>{" "}
                · {t("เลือกตำบล / แขวง", "Choose subdistrict")} ({matches.length}
                )
              </div>
              {matches.length > 5 && (
                <input
                  value={filter}
                  onChange={(e) => filterBy(e.target.value)}
                  placeholder={t(
                    "ค้นหาตำบล อำเภอ หรือเขต",
                    "Filter subdistrict or district",
                  )}
                  aria-label={title + " " + t("ค้นหาพื้นที่", "filter")}
                />
              )}
              <div className="area-list">
                {list.map((a) => (
                  <button
                    type="button"
                    key={formatArea(a)}
                    onClick={() => choose(a)}
                  >
                    {formatArea(a)}
                  </button>
                ))}
                {!list.length && (
                  <small>
                    {t(
                      "ไม่พบชื่อที่ค้นหา ลองพิมพ์ใหม่",
                      "No match. Try a different name.",
                    )}
                  </small>
                )}
              </div>
            </>
          )}
          {active && (
            <>
              {!matches.length && (
                <p role="status">
                  {t(
                    "ไม่พบรหัสนี้ ตรวจสอบอีกครั้ง",
                    "Unknown postcode. Please check it.",
                  )}
                </p>
              )}
              {!lookup && (
                <div className="fields">
                  {(["subdistrict", "district", "province"] as const).map(
                    (k, i) => (
                      <label key={k}>
                        {t(["ตำบล / แขวง", "อำเภอ / เขต", "จังหวัด"][i], k)}
                        <input
                          maxLength={80}
                          value={selected?.[k] ?? ""}
                          onChange={(e) =>
                            choose({
                              ...(selected ?? blankArea),
                              [k]: e.target.value,
                            })
                          }
                        />
                      </label>
                    ),
                  )}
                </div>
              )}
            </>
          )}
          {!lookup && !!matches.length && (
            <button
              className="area-switch"
              type="button"
              onClick={() => {
                choose(undefined);
                setManual(!manual);
                filterBy("");
              }}
            >
              {manual
                ? t("กลับไปเลือกพื้นที่", "Choose from list")
                : t("กรอกพื้นที่เอง", "Enter area manually")}
            </button>
          )}
        </div>
      )}
      {name && typed && line && <p className="area-preview">{address}</p>}
      {name && address.length > 160 && (
        <p role="alert">
          {t(
            "ที่อยู่รวมเกิน 160 ตัวอักษร กรุณาย่อ",
            "Shorten the full address to 160 characters.",
          )}
        </p>
      )}
    </div>
  );
}
export function PostalLookup() {
  const { t } = useShop();
  return (
    <Card
      title={t("ค้นหาตำบลและอำเภอ", "Find a postal area")}
      extra={<MapPin />}
    >
      <AreaPicker title={t("ค้นหาพื้นที่", "Lookup")} lookup />
      <details>
        <summary>{t("แหล่งข้อมูลพื้นที่", "Address data credits")}</summary>
        <small>{notice}</small>
      </details>
    </Card>
  );
}
