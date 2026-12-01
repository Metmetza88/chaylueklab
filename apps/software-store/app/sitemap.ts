import type { MetadataRoute } from "next";
import catalog from "@/lib/catalog.json";
import { catalogHref } from "@/lib/marketplace";
import { schoolCatalog } from "@/lib/school-offers";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = [
    "",
    "/products",
    catalogHref,
    "/categories",
    "/compare",
    "/demo",
    "/contact",
    "/guide",
    "/school-systems",
    "/privacy",
    "/terms",
  ];
  return [
    ...pages,
    ...schoolCatalog(catalog).flatMap(({ slug }) => [
      `/products/${slug}`,
      `/demo/${slug}`,
    ]),
  ].map((path) => ({ url: `https://store.chaylueklab.com${path}` }));
}
