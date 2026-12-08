import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { LoginForm } from "./form";
import { Logo } from "@/components/logo";

export default async function LoginPage() {
  if (await getUser()) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 to-slate-100 p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center"><Logo large /></div>
        <div className="card p-6">
          <h1 className="mb-4 text-lg font-bold">Sign in to your shift</h1>
          <LoginForm />
        </div>
        <div className="mt-4 rounded-lg bg-white/70 p-3 text-xs text-slate-600">
          <strong>Demo accounts</strong> (password <code>demo1234</code>): admin, nina (nurse), marco and priya (med techs), val (read only).
          All residents are fictional.
        </div>
      </div>
    </main>
  );
}
