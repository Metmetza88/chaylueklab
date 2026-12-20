// Make a self-contained demo without network dependencies.
import { readFileSync, writeFileSync } from "node:fs";
const read = (name) => readFileSync("dist" + name, "utf8");
const html = read("/index.html");
const js = read(html.match(/src="(\/assets\/[^"]+js)"/)[1]);
if (!js.includes("chaylueklab.demo.v1") || js.includes("auth.getSession") || process.env.VITE_MODE === "shop")
  throw Error("Demo builds only");
const css = read(html.match(/href="(\/assets\/[^"]+css)"/)[1]).replace(
  /url\((\/assets\/[^)]+\.woff2)\)/g,
  (_, name) =>
    "url(data:font/woff2;base64," +
    readFileSync("dist" + name).toString("base64") +
    ")",
);
// Only embed trusted local build output. Construct a new document rather than
// modifying tags in the input HTML.
const script = js.replace(/<\/script/gi, "<\\/script");
const style = css.replace(/<\/style/gi, "<\\/style");
writeFileSync("dist/DEMO.html", `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'">
<title>CHAYLUEKLAB EXPRESS • DEMO</title>
<style>${style}</style>
</head>
<body style="margin:0"><div id="root"></div>${process.argv.includes("--stuek") ? '<script>if(!location.hash)location.hash="stuek";</script>' : ""}<script type="module">${script}</script></body>
</html>`);
