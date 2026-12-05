import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { BUSINESS } from "@/lib/brand";
import { boardQuery } from "@/lib/voucher-queries";
import { saveBusiness } from "@/lib/vouchers.functions";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — M Sulaim" },
      { name: "description", content: "Manage your account, appearance and M Sulaim business details." },
      { property: "og:title", content: "Settings — M Sulaim" },
      { property: "og:description", content: "Account, appearance and business identity settings for M Sulaim." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(boardQuery),
  component: Settings,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <AppShell title="Settings">
      <div className="frost rounded-xl p-4 text-sm text-inkmuted">{(error as Error).message}</div>
    </AppShell>
  ),
});

function Settings() {
  const { data: board } = useSuspenseQuery(boardQuery);
  const queryClient = useQueryClient();
  const saveBusinessFn = useServerFn(saveBusiness);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [profileReady, setProfileReady] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [business, setBusiness] = useState({
    name: board.business.name || BUSINESS.name,
    subtitle: board.business.subtitle || BUSINESS.tagline,
    location: board.business.location || BUSINESS.location,
  });
  const [businessBusy, setBusinessBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        toast.error(error.message);
        setProfileReady(true);
        return;
      }
      const user = data.user;
      setEmail(user?.email ?? "");
      const savedName = user?.user_metadata["display_name"];
      setDisplayName(typeof savedName === "string" ? savedName : "");
      setProfileReady(true);
    });
    setDarkMode(localStorage.getItem("ms-theme") === "dark");
    return () => { active = false; };
  }, []);

  async function saveProfile() {
    setProfileBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ data: { display_name: displayName.trim() } });
      if (error) throw error;
      toast.success("Profile updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update your profile.");
    } finally {
      setProfileBusy(false);
    }
  }

  async function changePassword() {
    if (!password) {
      toast.error("Enter a new password.");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("The passwords do not match.");
      return;
    }
    setPasswordBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword("");
      setConfirmPassword("");
      toast.success("Password changed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change your password.");
    } finally {
      setPasswordBusy(false);
    }
  }

  function toggleTheme(enabled: boolean) {
    setDarkMode(enabled);
    document.documentElement.classList.toggle("dark", enabled);
    localStorage.setItem("ms-theme", enabled ? "dark" : "light");
  }

  async function saveBusinessDetails() {
    setBusinessBusy(true);
    try {
      await saveBusinessFn({ data: business });
      await queryClient.invalidateQueries({ queryKey: ["board"] });
      toast.success("Business details updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save business details.");
    } finally {
      setBusinessBusy(false);
    }
  }

  const labelClass = "block space-y-1.5 text-xs font-semibold text-inkmuted";

  return (
    <AppShell title="Settings" subtitle="Account and business">
      <section className="frost rounded-xl p-4 space-y-3">
        <h2 className="font-display text-base font-semibold text-ink">Profile</h2>
        <label className={labelClass}>Name
          <Input value={displayName} maxLength={80} onChange={(event) => setDisplayName(event.target.value)} />
        </label>
        <label className={labelClass}>Email
          <Input type="email" value={email} readOnly disabled />
        </label>
        <Button type="button" className="w-full" disabled={!profileReady || profileBusy} onClick={() => void saveProfile()}>
          {profileBusy ? "Saving…" : "Save profile"}
        </Button>
      </section>

      <section className="frost rounded-xl p-4 space-y-3">
        <h2 className="font-display text-base font-semibold text-ink">Password</h2>
        <label className={labelClass}>New password
          <Input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <label className={labelClass}>Confirm new password
          <Input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
        </label>
        <Button type="button" className="w-full" disabled={passwordBusy || !password || !confirmPassword} onClick={() => void changePassword()}>
          {passwordBusy ? "Updating…" : "Change password"}
        </Button>
      </section>

      <section className="frost rounded-xl p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">Dark appearance</h2>
            <p className="text-xs text-inkmuted">{darkMode ? "On" : "Off"}</p>
          </div>
          <Switch checked={darkMode} onCheckedChange={toggleTheme} aria-label="Dark appearance" />
        </div>
      </section>

      <section className="frost rounded-xl p-4 space-y-3">
        <h2 className="font-display text-base font-semibold text-ink">Business details</h2>
        <label className={labelClass}>Business name
          <Input value={business.name} maxLength={120} onChange={(event) => setBusiness({ ...business, name: event.target.value })} />
        </label>
        <label className={labelClass}>Subtitle
          <Input value={business.subtitle} maxLength={120} onChange={(event) => setBusiness({ ...business, subtitle: event.target.value })} />
        </label>
        <label className={labelClass}>Location
          <Input value={business.location} maxLength={120} onChange={(event) => setBusiness({ ...business, location: event.target.value })} />
        </label>
        <Button type="button" className="w-full" disabled={!business.name.trim() || businessBusy} onClick={() => void saveBusinessDetails()}>
          {businessBusy ? "Saving…" : "Save business details"}
        </Button>
      </section>
    </AppShell>
  );
}