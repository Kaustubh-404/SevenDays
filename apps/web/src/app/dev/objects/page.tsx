// Dev-only gallery of the object kit (tasks.md 2.6): every object in the cold, twilight and warm worlds. 404 in
// production builds.
import { notFound } from "next/navigation";
import { ObjectGallery } from "./ObjectGallery";

export const dynamic = "force-dynamic";
export const metadata = { title: "Object kit", robots: { index: false } };

export default function Page() {
  if (process.env.NODE_ENV === "production" && process.env.SD_GALLERY !== "1") notFound();
  return <ObjectGallery />;
}
