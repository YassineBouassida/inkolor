import { CategoryPage, categoryMetadata } from "@/components/category/category-page";

export async function generateMetadata({ params }: PageProps<"/[locale]/impression">) {
  return categoryMetadata("impression", (await params).locale);
}

export default async function Page({ params }: PageProps<"/[locale]/impression">) {
  return <CategoryPage slug="impression" locale={(await params).locale} />;
}
