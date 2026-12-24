import React from "react";
import { Button, Dialog, Flex, TextField } from "@radix-ui/themes";
import { useTranslation } from "react-i18next";
import { useAccount } from "@/contexts/AccountContext";
import { toast } from "sonner";

export function OAuthBindingButton({ bound, provider }: { bound: boolean; provider: string }) {
  const { t } = useTranslation();
  const { account, refresh } = useAccount();
  const [open, setOpen] = React.useState(false);
  const [code, setCode] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const requiresOTP = Boolean(account?.["2fa_enabled"]);
  const title = bound ? t("account_settings.unbind_sso", { provider }) : t("account_settings.bind_sso");
  async function confirm() {
    if (saving) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/oauth2/${bound ? "unbind" : "bind"}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ "2fa_code": code }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Request failed");
      if (bound) { setOpen(false); refresh(); toast.success(t("common.updated_successfully")); }
      else { window.location.href = data.data.url; }
    } catch (error) { toast.error(error instanceof Error ? error.message : "Request failed"); }
    finally { setSaving(false); }
  }
  return <Dialog.Root open={open} onOpenChange={(value) => { if (!saving) { setOpen(value); setCode(""); } }}>
    <Dialog.Trigger><Button>{title}</Button></Dialog.Trigger>
    <Dialog.Content maxWidth="420px">
      <Dialog.Title>{title}</Dialog.Title>
      <Dialog.Description>{bound ? t("account_settings.unbind_sso_warning", { provider }) : t("account_settings.bind_confirm", "确认后前往身份提供商完成账户绑定。")}</Dialog.Description>
      <form onSubmit={(event) => { event.preventDefault(); void confirm(); }}>
        <Flex direction="column" gap="3" mt="3">
          {requiresOTP && <TextField.Root autoFocus autoComplete="one-time-code" inputMode="numeric" maxLength={6} aria-label={t("account.2fa_otp_input_prompt")} placeholder="000000" disabled={saving} value={code} onChange={(event) => setCode(event.target.value)} />}
          <Flex justify="end" gap="2"><Button type="button" variant="soft" color="gray" disabled={saving} onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={saving || (requiresOTP && !/^\d{6}$/.test(code))}>{t("common.confirm")}</Button></Flex>
        </Flex>
      </form>
    </Dialog.Content>
  </Dialog.Root>;
}
