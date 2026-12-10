import { CategoryPage, categoryMetadata } from "@/components/category/category-page";

export async function generateMetadata({ params }: PageProps<"/[locale]/grand-format">) {
  return categoryMetadata("grand-format", (await params).locale);
}

export default async function Page({ params }: PageProps<"/[locale]/grand-format">) {
  return <CategoryPage slug="grand-format" locale={(await params).locale} />;
}
