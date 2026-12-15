import { describe, expect, it } from "vitest";
import { orderStatuses } from "@/db/schema";
import { orderStatusEmail, proofSentEmail, shopNoticeEmail } from "./emails";
import { filesOpen, isNotified } from "./rules";

describe("proofSentEmail", () => {
  it("tells the customer, in their language, where to approve the BAT", () => {
    const email = proofSentEmail({
      to: "sami@example.com",
      locale: "fr",
      name: "Sami",
      reference: "CMD-2026-0007",
      version: 2,
      note: "Couleurs <ajustées>",
      url: "https://inkolors.tn/compte/commandes/7?expires=1&signature=x",
    });
    expect(email.subject).toBe("Votre BAT pour la commande CMD-2026-0007");
    expect(email.text).toContain("version 2");
    expect(email.text).toContain("https://inkolors.tn/compte/commandes/7?expires=1&signature=x");
    expect(email.html).toContain("Couleurs &lt;ajustées&gt;");
    expect(email.html).not.toContain("<ajustées>");
    const arabic = proofSentEmail({
      ...email,
      to: "a@b.tn",
      locale: "ar",
      name: "سامي",
      reference: "CMD-2026-0007",
      version: 1,
      note: null,
      url: "https://x",
    });
    expect(arabic.html).toContain('dir="rtl"');
    expect(arabic.subject).toContain("CMD-2026-0007");
  });
});

describe("shopNoticeEmail", () => {
  const data = {
    to: ["atelier@example.com"],
    name: "Sami",
    reference: "CMD-2026-0007",
    adminUrl: "https://x/admin/commandes/7",
  };

  it("says what the customer did, with their correction word for word", () => {
    const rejected = shopNoticeEmail(data, {
      kind: "proofRejected",
      version: 1,
      comment: "Le téléphone est faux",
    });
    expect(rejected.subject).toBe("Correction demandée : commande CMD-2026-0007");
    expect(rejected.text).toContain("Le téléphone est faux");
    expect(shopNoticeEmail(data, { kind: "files", files: ["a.pdf", "b.pdf"] }).text).toContain(
      "a.pdf, b.pdf",
    );
    expect(shopNoticeEmail(data, { kind: "proofApproved", version: 2 }).subject).toBe(
      "BAT validé : commande CMD-2026-0007",
    );
  });
});

describe("filesOpen", () => {
  it("lets the customer send files until the BAT is approved", () => {
    expect(orderStatuses.filter(filesOpen)).toEqual(["new", "file_check", "proof_sent"]);
  });
});

describe("orderStatusEmail", () => {
  const base = {
    to: "sami@example.com",
    locale: "fr" as const,
    name: "Sami",
    reference: "CMD-2026-0007",
    url: "https://inkolors.tn/compte/commandes/7?expires=1&signature=x",
  };

  it("says a ready order is picked up at the workshop, or delivered", () => {
    const pickup = orderStatusEmail({ ...base, status: "ready", fulfilment: "pickup" });
    expect(pickup.subject).toBe("Votre commande CMD-2026-0007 est prête");
    expect(pickup.text).toContain("retirer à l'atelier");
    const delivery = orderStatusEmail({ ...base, status: "ready", fulfilment: "delivery" });
    expect(delivery.text).toContain("vous contacte pour la livraison");
    expect(delivery.text).toContain(base.url);
    const arabic = orderStatusEmail({
      ...base,
      locale: "ar",
      status: "production",
      fulfilment: "pickup",
    });
    expect(arabic.html).toContain('dir="rtl"');
    expect(arabic.subject).toContain("CMD-2026-0007");
  });

  it("is sent for the statuses the shop sets, not the customer's own steps", () => {
    expect(orderStatuses.filter(isNotified)).toEqual([
      "production",
      "ready",
      "shipped",
      "delivered",
      "cancelled",
    ]);
  });
});
