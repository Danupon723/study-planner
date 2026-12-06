import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Showcase } from "./showcase";

export const metadata: Metadata = { title: "Style guide | Study Planner", robots: { index: false, follow: false } };

/** เฉพาะ development — ใน production ตอบ 404 */
export default function StyleGuidePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Showcase />;
}
