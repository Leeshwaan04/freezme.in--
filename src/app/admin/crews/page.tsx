import type { Metadata } from "next";
import { AdminCrews } from "@/components/crews/AdminCrews";

export const metadata: Metadata = {
  title: "Crews admin",
  robots: { index: false, follow: false },
};

export default function AdminCrewsPage() {
  return <AdminCrews />;
}
