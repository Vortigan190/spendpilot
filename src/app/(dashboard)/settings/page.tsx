import { redirect } from "next/navigation";

// Billing is the only settings section so far; General and Integrations come later.
export default function SettingsPage() {
  redirect("/settings/billing");
}
