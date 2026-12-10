import { CategoryPage, categoryMetadata } from "@/components/category/category-page";

export async function generateMetadata({ params }: PageProps<"/[locale]/etiquettes">) {
  return categoryMetadata("etiquettes", (await params).locale);
}

export default async function Page({ params }: PageProps<"/[locale]/etiquettes">) {
  return <CategoryPage slug="etiquettes" locale={(await params).locale} />;
}
