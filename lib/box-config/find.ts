import type { Dims } from "./config";

// "Trouver la boîte pour mon produit" (docs/SUR-MESURE.md §3, step 1): the standard sizes the
// product fits in, with a margin on every side, smallest first. The product may lie any way
// round, so both sides are compared sorted.

export function sizesThatFit<T extends Dims>(
  product: Dims,
  marginMm: number,
  sizes: T[],
  limit = 3,
) {
  const need = [product.L, product.W, product.H].map((value) => value + 2 * marginMm);
  need.sort((a, b) => b - a);
  return sizes
    .filter((size) => {
      const inner = [size.L, size.W, size.H].sort((a, b) => b - a);
      return inner.every((value, index) => value >= need[index]);
    })
    .sort((a, b) => a.L * a.W * a.H - b.L * b.W * b.H)
    .slice(0, limit);
}
