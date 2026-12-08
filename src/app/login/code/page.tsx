import { redirect } from "next/navigation";
import { pendingMfaUserId } from "@/lib/auth";
import { Logo } from "@/components/logo";
import { CodeForm } from "./form";

export default async function LoginCodePage() {
  if (!(await pendingMfaUserId())) redirect("/login?expired=1");
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center"><Logo large /></div>
        <div className="card p-6">
          <h1 className="text-2xl">Enter your code</h1>
          <p className="mb-4 mt-1 text-sm text-slate-600">Open your authenticator app and type the 6-digit code for CareDose.</p>
          <CodeForm />
        </div>
        <p className="mt-4 text-center text-sm"><a href="/login" className="text-brand-800 underline">Start over</a></p>
      </div>
    </main>
  );
}
