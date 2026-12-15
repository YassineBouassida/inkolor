import { formatDinars } from "@/lib/money";
import { bt } from "./i18n";

// Audit log entries in plain French, for a request's timeline and the global Journal.

export function actionText(
  entityType: string,
  action: string,
  data: Record<string, unknown> | null,
) {
  const value = (key: string) => (data?.[key] == null ? "" : String(data[key]));
  const status = (key: string) => bt(`status.${value(key) as "new"}`);
  const role = (key: string) => bt(`role.${(value(key) || "staff") as "staff"}`);

  if (entityType === "quote") {
    switch (action) {
      case "created":
        return bt("quote.timeline.created", { reference: value("reference") });
      case "status_changed":
        return bt("quote.timeline.status_changed", { from: status("from"), to: status("to") });
      case "assigned":
        return bt("quote.timeline.assigned", { to: value("to") || bt("quotes.unassigned") });
      case "lines_changed":
        return bt("quote.timeline.lines_changed", {
          total: formatDinars(Number(data?.totalHt ?? 0)),
        });
      case "quote_emailed":
        return bt("quote.timeline.quote_emailed", { to: value("to") });
      case "notes_changed":
      case "archived":
      case "unarchived":
      case "quote_pdf":
      case "quote_accepted":
        return bt(`quote.timeline.${action}`);
      case "order_created":
        return bt("quote.timeline.order_created", { reference: value("reference") });
    }
  }
  if (entityType === "setting" && action === "updated") {
    return bt("journal.actions.setting_updated", { key: value("key") });
  }
  if (entityType === "user") {
    switch (action) {
      case "invited":
      case "reinvited":
        return bt(`journal.actions.user_${action}`, { email: value("email"), role: role("role") });
      case "role_changed":
        return bt("journal.actions.user_role_changed", { from: role("from"), to: role("to") });
      case "deactivated":
      case "reactivated":
        return bt(`journal.actions.user_${action}`);
    }
  }
  if (entityType === "product") {
    switch (action) {
      case "enabled":
      case "disabled":
        return bt(`journal.actions.product_${action}`);
      case "texts_changed":
        return bt("journal.actions.product_texts_changed", { version: value("version") });
      case "prices_changed":
        return bt("journal.actions.product_prices_changed", {
          added: value("added"),
          changed: value("changed"),
          removed: value("removed"),
        });
    }
  }
  if (entityType === "portfolio") {
    switch (action) {
      case "created":
      case "texts_changed":
      case "approved":
      case "unapproved":
      case "featured":
      case "unfeatured":
      case "archived":
      case "unarchived":
      case "moved":
        return bt(`journal.actions.portfolio_${action}`);
    }
  }
  if (entityType === "configurator") {
    switch (action) {
      case "model_enabled":
      case "model_disabled":
      case "options_changed":
      case "size_created":
      case "size_changed":
      case "size_archived":
      case "size_restored":
      case "print_changed":
      case "texts_changed":
        return bt(`journal.actions.configurator_${action}`, {
          model: value("model"),
          size: value("size"),
          version: value("version"),
        });
    }
  }
  if (entityType === "order") {
    const orderStatus = (key: string) => bt(`orders.status.${value(key) as "new"}`);
    switch (action) {
      case "created":
        return bt("journal.actions.order_created", { reference: value("reference") });
      case "status_changed":
        return bt("journal.actions.order_status_changed", {
          from: orderStatus("from"),
          to: orderStatus("to"),
        });
      case "proof_sent":
      case "proof_approved":
        return bt(`journal.actions.order_${action}`, { version: value("version") });
      case "proof_rejected":
        return bt("journal.actions.order_proof_rejected", {
          version: value("version"),
          comment: value("comment"),
        });
      case "files_added":
      case "file_replaced":
        return bt(`journal.actions.order_${action}`, { files: value("files") });
      case "payment_proof_added":
        return bt("journal.actions.order_payment_proof_added", { file: value("file") });
      case "payment_changed":
        return bt("journal.actions.order_payment_changed", {
          from: bt(`orders.paymentStatus.${value("from") as "pending"}`),
          to: bt(`orders.paymentStatus.${value("to") as "pending"}`),
        });
      case "status_emailed":
        return bt("journal.actions.order_status_emailed", { to: value("to") });
      case "notes_changed":
      case "archived":
      case "unarchived":
        return bt(`journal.actions.order_${action}`);
    }
  }
  if (entityType === "customers" && action === "exported") {
    return bt("journal.actions.customers_exported", { count: value("count") });
  }
  return `${entityType} · ${action}`;
}
