export type Email = {
  to: string | string[];
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: Uint8Array }[];
};

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Sent through Resend's HTTP API. Without RESEND_API_KEY the email is printed to the server
// console instead: always in development, and in production only on the e2e test server (E2E=1).
export async function sendEmail(email: Email) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    if (process.env.NODE_ENV === "production" && process.env.E2E !== "1") {
      throw new Error("RESEND_API_KEY is not set: emails can't be sent.");
    }
    const files =
      email.attachments?.map((file) => `\n[attachment] ${file.filename}`).join("") ?? "";
    console.info(
      `[email] to ${[email.to].flat().join(", ")}: ${email.subject}\n${email.text}${files}`,
    );
    return;
  }
  const { attachments, ...message } = email;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      ...message,
      // Resend takes attachments as base64.
      attachments: attachments?.map((file) => ({
        filename: file.filename,
        content: Buffer.from(file.content).toString("base64"),
      })),
    }),
  });
  if (!response.ok) {
    throw new Error(`Resend answered ${response.status}: ${await response.text()}`);
  }
}
