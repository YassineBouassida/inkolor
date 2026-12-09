import { notFound } from "next/navigation";

// Sends unknown paths to app/[locale]/not-found.tsx, inside the localized layout.
export default function CatchAll() {
  notFound();
}
