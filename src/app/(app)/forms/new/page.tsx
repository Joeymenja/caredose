import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { FormBuilder } from "@/components/form-builder";
import { saveTemplate } from "../actions";
import { ArrowLeft } from "lucide-react";

export default async function NewForm() {
  await requireUser("manageTraining");
  return (
    <>
      <Link href="/forms" className="no-print inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline"><ArrowLeft size={15} /> Forms</Link>
      <PageHeader title="Build a form" subtitle="Copy the questions from your paper form, in the same order, so staff recognize it." />
      <div className="card p-5">
        <ActionForm action={saveTemplate} submitLabel="Save form">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="t-name">Form name</label><input id="t-name" name="name" className="input" required placeholder="e.g. Weekly room check" /></div>
            <div>
              <span className="label">Filled out for</span>
              <div className="flex gap-2">
                <label className="chip cursor-pointer has-[:checked]:chip-on"><input type="radio" name="appliesTo" value="RESIDENT" defaultChecked className="sr-only" /> One resident</label>
                <label className="chip cursor-pointer has-[:checked]:chip-on"><input type="radio" name="appliesTo" value="HOUSE" className="sr-only" /> The whole house</label>
              </div>
            </div>
          </div>
          <div><label className="label" htmlFor="t-desc">Instructions for staff (optional)</label><input id="t-desc" name="description" className="input" placeholder="e.g. Every Sunday evening, with the resident present" /></div>
          <FormBuilder />
        </ActionForm>
      </div>
    </>
  );
}
