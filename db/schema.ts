import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  datetime,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  smallint,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

// MariaDB / MySQL schema. Money is an integer number of millimes (1 DT = 1000), phones are E.164,
// timestamps are UTC (the pool in db/index.ts sets the session time zone).

export type Localized = { fr: string; ar?: string; en?: string };

/** A product as described in seed/products.json (full types arrive with the form engine, P1.5). */
export type ProductDefinition = {
  slug: string;
  category: string;
  kind: "2d" | "quote";
  name: Localized;
  [key: string]: unknown;
};

// MariaDB stores JSON as LONGTEXT and hands back a string; the pool sets `jsonStrings` so MySQL
// does the same, and the value is parsed here.
function json<T>(name: string) {
  return customType<{ data: T; driverData: string }>({
    dataType: () => "json",
    toDriver: (value) => JSON.stringify(value),
    fromDriver: (value) => JSON.parse(value) as T,
  })(name);
}

const id = () => int("id", { unsigned: true }).autoincrement().primaryKey();
const intRef = (name: string) => int(name, { unsigned: true });
const userRef = (name: string) => varchar(name, { length: 36 });
const createdAt = () =>
  datetime("created_at", { mode: "date", fsp: 3 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`);
const updatedAt = () =>
  datetime("updated_at", { mode: "date", fsp: 3 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`)
    .$onUpdate(() => new Date());

export const roles = ["admin", "staff", "customer"] as const;

export const users = mysqlTable("users", {
  // Text id: Better Auth (P0.5) generates its own ids.
  id: varchar("id", { length: 36 }).primaryKey(),
  name: varchar("name", { length: 150 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: mysqlEnum("role", roles).notNull().default("customer"),
  phone: varchar("phone", { length: 16 }),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// Better Auth tables (lib/auth.ts). Field names follow Better Auth's model.
export const sessions = mysqlTable(
  "sessions",
  {
    id: varchar("id", { length: 255 }).primaryKey(),
    token: varchar("token", { length: 255 }).notNull().unique(),
    userId: userRef("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: datetime("expires_at", { mode: "date", fsp: 3 }).notNull(),
    ipAddress: varchar("ip_address", { length: 45 }),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const accounts = mysqlTable(
  "accounts",
  {
    id: varchar("id", { length: 255 }).primaryKey(),
    accountId: varchar("account_id", { length: 255 }).notNull(),
    providerId: varchar("provider_id", { length: 50 }).notNull(),
    userId: userRef("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: datetime("access_token_expires_at", { mode: "date", fsp: 3 }),
    refreshTokenExpiresAt: datetime("refresh_token_expires_at", { mode: "date", fsp: 3 }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

// Magic link tokens (and other one-time values).
export const verifications = mysqlTable(
  "verifications",
  {
    id: varchar("id", { length: 255 }).primaryKey(),
    identifier: varchar("identifier", { length: 255 }).notNull(),
    value: text("value").notNull(),
    expiresAt: datetime("expires_at", { mode: "date", fsp: 3 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

export const products = mysqlTable(
  "products",
  {
    id: id(),
    slug: varchar("slug", { length: 100 }).notNull().unique(),
    category: varchar("category", { length: 50 }).notNull(),
    kind: mysqlEnum("kind", ["2d", "quote"]).notNull(),
    enabled: boolean("enabled").notNull().default(true),
    sortOrder: int("sort_order").notNull().default(0),
    // Bumped whenever `schema` changes; quotes and orders keep the version they were made with.
    version: int("version", { unsigned: true }).notNull().default(1),
    schema: json<ProductDefinition>("schema").notNull(),
    // Set when the back office edits the definition: from then on `pnpm db:seed` leaves it alone.
    schemaEditedAt: datetime("schema_edited_at", { mode: "date", fsp: 3 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("products_category_idx").on(t.category)],
);

export const priceKinds = ["grid", "area", "addon"] as const;
export const priceUnits = ["tier", "piece", "order", "m2", "linear_m", "percent"] as const;

// Prices the shop enters in the admin (Phase 3). No row = "Sur devis".
export const productPrices = mysqlTable(
  "product_prices",
  {
    id: id(),
    productId: intRef("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    kind: mysqlEnum("kind", priceKinds).notNull(),
    // Grid: "format=standard;paper=couche-mat-350;sides=recto". Area: the material. Add-on: "field=option".
    combo: varchar("combo", { length: 255 }).notNull(),
    // Quantity tier of a grid cell; 0 when the price doesn't depend on a tier.
    quantity: int("quantity", { unsigned: true }).notNull().default(0),
    unit: mysqlEnum("unit", priceUnits).notNull(),
    // Millimes HT, or hundredths of a percent when unit is "percent".
    amount: int("amount").notNull(),
    updatedBy: userRef("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("product_prices_cell_idx").on(t.productId, t.kind, t.combo, t.quantity)],
);

// Sur-mesure configurators (docs/SUR-MESURE.md): box models and the floor display.
export const configModels = mysqlTable("config_models", {
  id: varchar("id", { length: 50 }).primaryKey(),
  type: mysqlEnum("type", ["box", "display"]).notNull(),
  name: json<Localized>("name").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  sortOrder: int("sort_order").notNull().default(0),
  version: int("version", { unsigned: true }).notNull().default(1),
  // The rest of the model from seed/configurator.json: board colours and grades, faces, limits and
  // pack step for boxes; ranges and shapes for the display. Panel geometry lives in lib/box/.
  options: json<Record<string, unknown>>("options").notNull(),
  // Set when the back office edits the options (quantities, limits, ranges): from then on
  // `pnpm db:seed` leaves them alone.
  optionsEditedAt: datetime("options_edited_at", { mode: "date", fsp: 3 }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const configSizes = mysqlTable(
  "config_sizes",
  {
    id: id(),
    modelId: varchar("model_id", { length: 50 })
      .notNull()
      .references(() => configModels.id, { onDelete: "cascade" }),
    lengthMm: int("length_mm", { unsigned: true }).notNull(),
    widthMm: int("width_mm", { unsigned: true }).notNull(),
    heightMm: int("height_mm", { unsigned: true }).notNull(),
    activities: json<string[]>("activities").notNull(),
    hint: json<Localized>("hint"),
    whiteAvailable: boolean("white_available").notNull().default(false),
    // Price per piece in millimes HT; null = "Sur devis".
    priceBrownMillimes: int("price_brown_millimes", { unsigned: true }),
    priceWhiteMillimes: int("price_white_millimes", { unsigned: true }),
    archived: boolean("archived").notNull().default(false),
    sortOrder: int("sort_order").notNull().default(0),
    // Set when the back office edits the size: from then on `pnpm db:seed` leaves it alone.
    editedAt: datetime("edited_at", { mode: "date", fsp: 3 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("config_sizes_model_dims_idx").on(t.modelId, t.lengthMm, t.widthMm, t.heightMm),
  ],
);

export const configSettings = mysqlTable("config_settings", {
  key: varchar("key", { length: 100 }).primaryKey(),
  value: json<unknown>("value").notNull(),
  updatedBy: userRef("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: updatedAt(),
});

export const portfolioItems = mysqlTable(
  "portfolio_items",
  {
    id: id(),
    // "/media/portfolio/<name>.jpg": a file in private storage (portfolio/), served by that route
    // to everyone once approved, to the team only before.
    file: varchar("file", { length: 255 }).notNull().unique(),
    category: varchar("category", { length: 50 }).notNull(),
    title: json<Localized>("title").notNull(),
    caption: json<Localized>("caption"),
    alt: json<Localized>("alt").notNull(),
    client: varchar("client", { length: 150 }),
    // Only approved items are shown on the public site.
    clientApproved: boolean("client_approved").notNull().default(false),
    featured: boolean("featured").notNull().default(false),
    width: int("width", { unsigned: true }).notNull(),
    height: int("height", { unsigned: true }).notNull(),
    sortOrder: int("sort_order").notNull().default(0),
    archived: boolean("archived").notNull().default(false),
    // Set when the back office edits the texts: from then on `pnpm db:seed` leaves them alone.
    textsEditedAt: datetime("texts_edited_at", { mode: "date", fsp: 3 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("portfolio_items_category_idx").on(t.category)],
);

export const quoteSources = ["product", "box", "display", "custom", "contact"] as const;
export type QuoteSource = (typeof quoteSources)[number];
export const quoteStatuses = [
  "new",
  "studying",
  "quote_sent",
  "accepted",
  "proof",
  "production",
  "delivered",
  "refused",
  "dropped",
] as const;

export const quoteRequests = mysqlTable(
  "quote_requests",
  {
    id: id(),
    // "IO-2026-0001"
    reference: varchar("reference", { length: 20 }).notNull().unique(),
    source: mysqlEnum("source", quoteSources).notNull(),
    productId: intRef("product_id").references(() => products.id, { onDelete: "set null" }),
    modelId: varchar("model_id", { length: 50 }).references(() => configModels.id, {
      onDelete: "set null",
    }),
    // Version of the product or model the configuration was made with.
    modelVersion: int("model_version", { unsigned: true }),
    config: json<Record<string, unknown>>("config"),
    quantity: int("quantity", { unsigned: true }),
    // Computed on the server, TTC; null = "Sur devis".
    indicativeTotalMillimes: int("indicative_total_millimes", { unsigned: true }),
    name: varchar("name", { length: 150 }).notNull(),
    company: varchar("company", { length: 150 }),
    phone: varchar("phone", { length: 16 }).notNull(),
    email: varchar("email", { length: 255 }),
    city: varchar("city", { length: 100 }),
    address: text("address"),
    message: text("message"),
    locale: mysqlEnum("locale", ["fr", "ar"]).notNull().default("fr"),
    customerId: userRef("customer_id").references(() => users.id, { onDelete: "set null" }),
    status: mysqlEnum("status", quoteStatuses).notNull().default("new"),
    assignedTo: userRef("assigned_to").references(() => users.id, { onDelete: "set null" }),
    // Never shown to the customer.
    internalNotes: text("internal_notes"),
    archived: boolean("archived").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("quote_requests_status_idx").on(t.status),
    index("quote_requests_created_at_idx").on(t.createdAt),
    index("quote_requests_phone_idx").on(t.phone),
    index("quote_requests_email_idx").on(t.email),
  ],
);

export const quoteLines = mysqlTable(
  "quote_lines",
  {
    id: id(),
    quoteRequestId: intRef("quote_request_id")
      .notNull()
      .references(() => quoteRequests.id, { onDelete: "cascade" }),
    position: smallint("position", { unsigned: true }).notNull().default(0),
    designation: varchar("designation", { length: 500 }).notNull(),
    quantity: int("quantity", { unsigned: true }).notNull().default(1),
    // Millimes HT; negative for a discount line.
    unitPriceMillimes: int("unit_price_millimes").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("quote_lines_quote_request_idx").on(t.quoteRequestId)],
);

// Online ordering (docs/PLAN.md P3.3). The cart lives on the server, keyed by a random id in an
// httpOnly cookie: what it holds are choices, never prices (recomputed every time it's shown).
export const cartItems = mysqlTable(
  "cart_items",
  {
    id: id(),
    cartId: varchar("cart_id", { length: 36 }).notNull(),
    productId: intRef("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    // The product's version when added: checked again against the product as it is now.
    productVersion: int("product_version", { unsigned: true }).notNull(),
    values: json<Record<string, unknown>>("values").notNull(),
    // Print files (`uploads` ids), attached to the order when it's placed.
    artwork: json<string[]>("artwork").notNull(),
    // "Commander à nouveau" (P3.4): the order whose files the shop reuses for this line.
    reorderOf: varchar("reorder_of", { length: 20 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("cart_items_cart_idx").on(t.cartId)],
);

// Order statuses follow the production board (P3.5): new → files to check → BAT sent → BAT
// approved → in production → ready / shipped → delivered.
export const orderStatuses = [
  "new",
  "file_check",
  "proof_sent",
  "proof_approved",
  "production",
  "ready",
  "shipped",
  "delivered",
  "cancelled",
] as const;
export const paymentMethods = ["cash", "transfer", "d17"] as const;
export const paymentStatuses = ["pending", "proof_received", "deposit_paid", "paid"] as const;
export const fulfilments = ["pickup", "delivery"] as const;
export type PaymentMethod = (typeof paymentMethods)[number];
export type Fulfilment = (typeof fulfilments)[number];

export type OrderLine = { label: string; value: string };

export const orders = mysqlTable(
  "orders",
  {
    id: id(),
    // "CMD-2026-0001"
    reference: varchar("reference", { length: 20 }).notNull().unique(),
    status: mysqlEnum("status", orderStatuses).notNull().default("new"),
    // An order made from an accepted quote: one order per quote.
    quoteRequestId: intRef("quote_request_id")
      .unique()
      .references(() => quoteRequests.id, { onDelete: "set null" }),
    name: varchar("name", { length: 150 }).notNull(),
    company: varchar("company", { length: 150 }),
    // Matricule fiscal, optional (companies want it on the invoice).
    taxId: varchar("tax_id", { length: 30 }),
    phone: varchar("phone", { length: 16 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    fulfilment: mysqlEnum("fulfilment", fulfilments).notNull(),
    city: varchar("city", { length: 100 }),
    address: text("address"),
    paymentMethod: mysqlEnum("payment_method", paymentMethods).notNull(),
    paymentStatus: mysqlEnum("payment_status", paymentStatuses).notNull().default("pending"),
    // Computed on the server when the order is placed. Delivery isn't included: its fee is
    // confirmed by the shop (docs/PLAN.md, open question 7).
    totalHtMillimes: int("total_ht_millimes", { unsigned: true }).notNull(),
    vatMillimes: int("vat_millimes", { unsigned: true }).notNull(),
    totalTtcMillimes: int("total_ttc_millimes", { unsigned: true }).notNull(),
    vatBasisPoints: smallint("vat_basis_points", { unsigned: true }).notNull(),
    // The deposit asked for when the order was placed (setting), if any.
    depositBasisPoints: smallint("deposit_basis_points", { unsigned: true }),
    depositMillimes: int("deposit_millimes", { unsigned: true }),
    message: text("message"),
    locale: mysqlEnum("locale", ["fr", "ar"]).notNull().default("fr"),
    customerId: userRef("customer_id").references(() => users.id, { onDelete: "set null" }),
    // Never shown to the customer.
    internalNotes: text("internal_notes"),
    archived: boolean("archived").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("orders_status_idx").on(t.status),
    index("orders_created_at_idx").on(t.createdAt),
    index("orders_email_idx").on(t.email),
  ],
);

export const orderItems = mysqlTable(
  "order_items",
  {
    id: id(),
    orderId: intRef("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    position: smallint("position", { unsigned: true }).notNull().default(0),
    productId: intRef("product_id").references(() => products.id, { onDelete: "set null" }),
    productVersion: int("product_version", { unsigned: true }),
    // The choices and a copy of the product as it was ordered (docs/PRODUCT-FORMS.md §1), or
    // the quote line it comes from.
    config: json<Record<string, unknown>>("config"),
    designation: varchar("designation", { length: 500 }).notNull(),
    // The options in plain words, in both languages, as shown when ordering.
    summary: json<{ fr: OrderLine[]; ar: OrderLine[] }>("summary").notNull(),
    quantity: int("quantity", { unsigned: true }).notNull(),
    // HT for the whole line (a grid price is a total per tier, not always a whole unit price).
    totalHtMillimes: int("total_ht_millimes").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

// The proofs (BAT) of an order (P3.4): each version the shop sends, and the customer's answer.
export const proofStatuses = ["pending", "approved", "rejected"] as const;
export type ProofStatus = (typeof proofStatuses)[number];

export const orderProofs = mysqlTable(
  "order_proofs",
  {
    id: id(),
    orderId: intRef("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    uploadId: varchar("upload_id", { length: 36 })
      .notNull()
      .references(() => uploads.id),
    // 1, 2, 3… for the order.
    version: smallint("version", { unsigned: true }).notNull(),
    // The shop's word to the customer ("couleurs ajustées…").
    note: text("note"),
    status: mysqlEnum("status", proofStatuses).notNull().default("pending"),
    // The customer's comment: required to ask for a correction.
    comment: text("comment"),
    decidedAt: datetime("decided_at", { mode: "date", fsp: 3 }),
    createdBy: userRef("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("order_proofs_order_idx").on(t.orderId)],
);

export const uploadPurposes = [
  "artwork",
  "photo",
  "snapshot",
  "dieline",
  "quote_pdf",
  "bat",
  "payment_proof",
] as const;

// Files in the private bucket (P0.6). Read only through signed URLs, by an admin or the owner.
export const uploads = mysqlTable(
  "uploads",
  {
    // Random so an id sent from a form can't be guessed.
    id: varchar("id", { length: 36 })
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    storageKey: varchar("storage_key", { length: 512 }).notNull().unique(),
    originalName: varchar("original_name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    sizeBytes: int("size_bytes", { unsigned: true }).notNull(),
    purpose: mysqlEnum("purpose", uploadPurposes).notNull(),
    // "pending" once the presigned URL is issued, "uploaded" once the browser confirms.
    status: mysqlEnum("status", ["pending", "uploaded"]).notNull().default("pending"),
    ownerId: userRef("owner_id").references(() => users.id, { onDelete: "set null" }),
    quoteRequestId: intRef("quote_request_id").references(() => quoteRequests.id, {
      onDelete: "set null",
    }),
    // Print files and payment proofs of an order.
    orderId: intRef("order_id").references(() => orders.id, { onDelete: "set null" }),
    // A customer's print file replaced by a newer one (P3.4): kept, never deleted.
    replacedAt: datetime("replaced_at", { mode: "date", fsp: 3 }),
    // Box or display face the artwork is placed on (3D configurators).
    face: varchar("face", { length: 30 }),
    // Results of the automatic file checks, shown as badges.
    checks: json<Record<string, unknown>>("checks"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("uploads_quote_request_idx").on(t.quoteRequestId),
    index("uploads_order_idx").on(t.orderId),
  ],
);

export const settings = mysqlTable("settings", {
  key: varchar("key", { length: 100 }).primaryKey(),
  value: json<unknown>("value").notNull(),
  updatedBy: userRef("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: updatedAt(),
});

export const auditLog = mysqlTable(
  "audit_log",
  {
    id: id(),
    // Null for actions by the system or a visitor.
    userId: userRef("user_id").references(() => users.id, { onDelete: "set null" }),
    // e.g. "quote.status_changed"
    action: varchar("action", { length: 50 }).notNull(),
    entityType: varchar("entity_type", { length: 50 }).notNull(),
    entityId: varchar("entity_id", { length: 50 }).notNull(),
    data: json<Record<string, unknown>>("data"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_log_entity_idx").on(t.entityType, t.entityId),
    index("audit_log_created_at_idx").on(t.createdAt),
  ],
);
