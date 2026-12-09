import type { ComponentProps } from "react";
import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

const navigation = createNavigation(routing);

export const { redirect, usePathname, useRouter, getPathname } = navigation;

/**
 * next-intl's Link with prefetching off. French URLs have no prefix, so the proxy rewrites them
 * (/produits → /fr/produits), and Next 16 prefetches a rewritten URL's segments in an endless loop:
 * thousands of requests per second for each link on screen (seen with Next 16.5.1 and
 * next-intl 4.16.4). Pages still load on click. Try `prefetch` again after upgrading either one.
 */
export function Link(props: ComponentProps<typeof navigation.Link>) {
  return <navigation.Link prefetch={false} {...props} />;
}
