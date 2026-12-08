import { AdminPage } from "./shared";
import { FixtureCsvImporter } from "@/components/admin/FixtureCsvImporter";

export default function AdminImports() {
  return (
    <AdminPage
      title="Bulk Data Imports"
      sub="Ingest tournament schedules, fixtures, and school competition sheets directly from CSV and Excel spreadsheets with automatic team matching."
    >
      <div className="mt-4">
        <FixtureCsvImporter />
      </div>
    </AdminPage>
  );
}
