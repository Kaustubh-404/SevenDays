// /haunt/search — exact @handle search (§17.2.12, FR-BOND-011…013). Never autocomplete, never list.
import type { Metadata } from "next";
import { HandleSearch } from "@/features/haunt/HandleSearch";

export const metadata: Metadata = { title: "Find a friend", robots: { index: false, follow: false } };

export default function SearchPage() {
  return <HandleSearch />;
}
