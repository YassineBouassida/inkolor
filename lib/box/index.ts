// Box geometry (docs/SUR-MESURE.md §3): pure TypeScript, no React. One model gives the flat
// blank, the dieline (SVG, PDF) and, with P2.3, the 3D box.

export { dieline, type Dieline, type Path } from "./dieline.ts";
export { evaluate } from "./expr.ts";
export { layoutFlat } from "./layout.ts";
export { boxModels } from "./models/index.ts";
export { toPDF } from "./pdf.ts";
export { toSVG, type SvgOptions } from "./svg.ts";
export type * from "./types.ts";
