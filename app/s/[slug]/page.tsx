import CustomerPrintForm from "@/components/customer-print-form";

export const dynamic = "force-dynamic";

export default async function ShopPrintPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <CustomerPrintForm shopSlug={slug} />;
}