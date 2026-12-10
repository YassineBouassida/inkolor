/** Public address of the site, for absolute URLs (metadata, JSON-LD). No trailing slash. */
export const siteUrl = (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
