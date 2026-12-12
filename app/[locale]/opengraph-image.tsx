import { ImageResponse } from "next/og";

// The picture shown when a page is shared (1200 × 630). LANDING.md asks for the packaging photo
// with the logo; that photo waits for the client's approval (PLAN.md P1.13), so until then this
// is a brand card with no photo. Text in French on both locales: the image font has no Arabic.

export const alt = "INK'OLORS, imprimerie à Sfax";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const cmyk = ["#00a3e0", "#e5007e", "#ffd100", "#1e1a21"];

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#6c1878",
        color: "#ffffff",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", padding: "90px 90px 0" }}>
        <div style={{ fontSize: 112, fontWeight: 700, letterSpacing: 4 }}>INK&apos;OLORS</div>
        <div style={{ fontSize: 46, marginTop: 18, color: "#f1dbf0" }}>Imprimerie à Sfax</div>
        <div style={{ fontSize: 34, marginTop: 36, color: "#e3c6e6" }}>
          Offset · Numérique · Packaging · Grand format
        </div>
      </div>
      <div style={{ display: "flex", height: 22 }}>
        {cmyk.map((color) => (
          <div key={color} style={{ flex: 1, background: color }} />
        ))}
      </div>
    </div>,
    size,
  );
}
