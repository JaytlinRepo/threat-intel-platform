import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetail } from "@/components/landing/product-detail";
import { BRAND_NAME } from "@/lib/brand";
import { CORE_PRODUCTS, getCoreProduct } from "@/lib/marketing/products";

export function generateStaticParams() {
  return CORE_PRODUCTS.map((product) => ({ slug: product.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const product = getCoreProduct(params.slug);
  if (!product) return { title: `Product · ${BRAND_NAME}` };
  return {
    title: `${product.name} · ${product.tagline} · ${BRAND_NAME}`,
    description: product.summary,
  };
}

export default function ProductPage({ params }: { params: { slug: string } }) {
  const product = getCoreProduct(params.slug);
  if (!product) notFound();
  return <ProductDetail product={product} />;
}
