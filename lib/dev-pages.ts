/**
 * Dev-only pages (styleguide, form previews): on in development, and in the e2e test build
 * (built with E2E=1, as CI does). A real production build answers 404.
 */
export function devPagesEnabled() {
  return process.env.NODE_ENV !== "production" || process.env.E2E === "1";
}
