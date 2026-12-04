// /u/[handle] — a profile (§17.2.11, §8.3; FR-PROF-006…008). Visible only to bonds and to you; a minimal card for
// everyone else; blocked or unknown reads exactly as "No one by that name haunts here". Loaded client-side.
import type { Metadata } from "next";
import { ProfileView } from "@/features/haunt/ProfileView";

type Props = { params: Promise<{ handle: string }> };

export const metadata: Metadata = { title: "Profile", robots: { index: false, follow: false } };

export default async function ProfilePage({ params }: Props) {
  const { handle } = await params;
  let h = handle;
  try {
    h = decodeURIComponent(handle);
  } catch {
    /* malformed escape: the API answers 404 for it */
  }
  return <ProfileView key={h} handle={h.slice(0, 40)} />;
}
