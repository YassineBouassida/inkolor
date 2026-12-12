import { mkdir, writeFile } from "node:fs/promises";
import { boxModels, dieline, toPDF, toSVG } from "../lib/box/index.ts";

// pnpm box:dieline <model> <L> <W> <H> [t]
// Writes the dieline of one box (inner sizes in mm, board thickness t, default 3) as SVG and PDF
// at 1:1 into dielines/, for the shop's test print (docs/PLAN.md P2.2).

const [id, ...numbers] = process.argv.slice(2);
const [L, W, H, t = 3] = numbers.map(Number);
const model = boxModels[id ?? ""];
if (!model || ![L, W, H, t].every((value) => Number.isFinite(value) && value > 0)) {
  console.error(`Usage: pnpm box:dieline <${Object.keys(boxModels).join("|")}> <L> <W> <H> [t]`);
  console.error("Example: pnpm box:dieline mailer-0427 200 150 60 3");
  process.exit(1);
}

const dims = { L, W, H, t };
const result = dieline(model, dims);
const options = { title: `${id} (${L} × ${W} × ${H} mm, carton ${t} mm)`, dims, date: new Date() };
const name = `dielines/${id}-${L}x${W}x${H}`;
await mkdir("dielines", { recursive: true });
await writeFile(`${name}.svg`, toSVG(result, options));
await writeFile(`${name}.pdf`, await toPDF(result, options));
const { w, h } = result.flatSize;
console.log(`${name}.svg and .pdf: blank ${Math.round(w)} × ${Math.round(h)} mm, print at 100 %.`);
