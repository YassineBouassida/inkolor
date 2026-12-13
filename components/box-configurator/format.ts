import { formatDinars } from "@/lib/money";
import type { Dims } from "@/lib/box-config/config";

// Numbers in a sentence that may be Arabic: isolated (FSI … PDI) so they keep their order.

export const dimsText = (size: Dims) => `⁨${size.L} × ${size.W} × ${size.H} mm⁩`;

export const priceText = (millimes: number) => `⁨${formatDinars(millimes)}⁩`;
