import { CategoryPage, categoryMetadata } from "@/components/category/category-page";

export async function generateMetadata({ params }: PageProps<"/[locale]/packaging">) {
  return categoryMetadata("packaging", (await params).locale);
}

export default async function Page({ params }: PageProps<"/[locale]/packaging">) {
  return <CategoryPage slug="packaging" locale={(await params).locale} />;
}
