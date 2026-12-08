import QRCode from "qrcode";
import { ActionForm } from "@/components/action-form";
import { confirmTotp, disableTotp, startTotp } from "./actions";
import { openSecret, otpauthUrl } from "@/lib/totp";
import { ShieldCheck } from "lucide-react";

/** Turn on two-step sign-in with any authenticator app. */
export async function TwoStep({ user, required }: { user: { username: string; totpEnabled: boolean; totpSecret: string | null }; required: boolean }) {
  if (user.totpEnabled)
    return (
      <div className="space-y-3">
        <p className="flex items-center gap-2 text-sm text-brand-800"><ShieldCheck size={18} /> On. Password sign-ins ask for a code from your app.</p>
        {!required && (
          <ActionForm action={disableTotp} submitLabel="Turn off" className="flex flex-wrap items-end gap-2" danger>
            <div className="flex-1"><label className="label">Your password</label><input name="current" type="password" className="input" required autoComplete="current-password" /></div>
          </ActionForm>
        )}
      </div>
    );
  if (!user.totpSecret)
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-700">{required ? "Your role needs this. " : ""}Adds a 6-digit code from an app on your phone (Google Authenticator, Microsoft Authenticator, 1Password) when you sign in with your password. PIN sign-in on a house tablet doesn&apos;t change.</p>
        <ActionForm action={startTotp} submitLabel="Set it up"><span /></ActionForm>
      </div>
    );
  const key = openSecret(user.totpSecret);
  const url = otpauthUrl(key, user.username);
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#1d1b16", light: "#ffffff" } });
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-700">1. In your authenticator app, add an account and scan this code.</p>
      <div className="flex flex-wrap items-center gap-4">
        <div className="size-40 rounded-m3-sm bg-white p-2" dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="text-xs text-slate-600">Can&apos;t scan? Type this key:<div className="mt-1 break-all font-mono text-sm text-slate-900">{key.match(/.{1,4}/g)?.join(" ")}</div></div>
      </div>
      <p className="text-sm text-slate-700">2. Type the 6-digit code it shows.</p>
      <ActionForm action={confirmTotp} submitLabel="Turn on" className="flex flex-wrap items-end gap-2">
        <input name="code" className="input w-40 text-center text-xl tracking-[0.3em]" inputMode="numeric" pattern="\d{6}" maxLength={6} required autoComplete="one-time-code" aria-label="6-digit code" />
      </ActionForm>
    </div>
  );
}
