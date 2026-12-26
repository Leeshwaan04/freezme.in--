import type { Metadata } from "next";
import { MyCrew } from "@/components/crews/MyCrew";

export const metadata: Metadata = {
  title: "Your crew",
  description: "Your Freezme Saturdays: the seats you asked for, and a way to free one if you can't make it.",
  robots: { index: false, follow: false },
};

export default function MyCrewPage() {
  return <MyCrew />;
}
