import { redirect } from "next/navigation";

/** The count now lives on the Med keys screen. */
export default function ShiftCountPage() {
  redirect("/keys");
}
