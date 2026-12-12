import { LegalPage, legalMetadata } from "@/components/legal/legal-page";

export async function generateMetadata({ params }: PageProps<"/[locale]/mentions-legales">) {
  return legalMetadata("legalNotice", (await params).locale);
}

export default async function LegalNoticePage({ params }: PageProps<"/[locale]/mentions-legales">) {
  return <LegalPage kind="legalNotice" locale={(await params).locale} />;
}
