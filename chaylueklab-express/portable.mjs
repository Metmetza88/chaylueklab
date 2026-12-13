// Make a self-contained demo without network dependencies.
import { readFileSync, writeFileSync } from "node:fs";
const read = (name) => readFileSync("dist" + name, "utf8");
const html = read("/index.html");
const js = read(html.match(/src="(\/assets\/[^"]+js)"/)[1]);
if (js.includes("auth.getSession") || process.env.VITE_MODE === "shop")
  throw Error("Demo builds only");
const css = read(html.match(/href="(\/assets\/[^"]+css)"/)[1]).replace(
  /url\((\/assets\/[^)]+\.woff2)\)/g,
  (_, name) =>
    "url(data:font/woff2;base64," +
    readFileSync("dist" + name).toString("base64") +
    ")",
);
writeFileSync(
  "dist/DEMO.html",
  html
    .replace(/<link[^>]+>/g, "")
    .replace(
      /<script.*?<\/script>/,
      () =>
        "<style>" +
        css +
        '</style><script type="module">' +
        js.replace(/<\/script/gi, "<\\/script") +
        "</script>",
    ),
);
