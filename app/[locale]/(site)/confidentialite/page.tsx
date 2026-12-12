import { LegalPage, legalMetadata } from "@/components/legal/legal-page";

export async function generateMetadata({ params }: PageProps<"/[locale]/confidentialite">) {
  return legalMetadata("privacy", (await params).locale);
}

export default async function PrivacyPage({ params }: PageProps<"/[locale]/confidentialite">) {
  return <LegalPage kind="privacy" locale={(await params).locale} />;
}
