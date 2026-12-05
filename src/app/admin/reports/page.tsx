import AdminReportsClient from "@/components/AdminReportsClient";
import { buildMetadata } from "@/config/site";
import { buildNoIndexMetadata } from "@/lib/seo";

export const metadata = buildMetadata(buildNoIndexMetadata("Reports & Archives | Fit Bazar Admin", "Private Fit Bazar reports and archives.", "/admin/reports"));

export default function AdminReportsPage() {
  return <AdminReportsClient />;
}
