"use client";

// Last resort, when the locale layout itself fails: no fonts, no messages, so the text is in
// both languages and the styles are inline.

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="fr">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "Arial, sans-serif",
          background: "#faf7f4",
          color: "#1e1a21",
          textAlign: "center",
          padding: 24,
        }}
      >
        <main>
          <p style={{ color: "#6c1878", fontWeight: 700, fontSize: 22 }}>INK&apos;OLORS</p>
          <h1 style={{ fontSize: 26 }}>Une erreur est survenue</h1>
          <p lang="ar" dir="rtl" style={{ fontSize: 20 }}>
            حدث خطأ
          </p>
          <p>Réessayez dans un instant, ou appelez-nous au 22 500 930.</p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 12,
              padding: "12px 22px",
              border: 0,
              borderRadius: 10,
              background: "#6c1878",
              color: "#fff",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Réessayer · أعد المحاولة
          </button>
        </main>
      </body>
    </html>
  );
}
