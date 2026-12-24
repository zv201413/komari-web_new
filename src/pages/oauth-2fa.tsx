import React from "react";
import { Button, Flex, Text, TextField } from "@radix-ui/themes";
import { useTranslation } from "react-i18next";

export default function OAuthSecondFactorPage() {
  const { t } = useTranslation();
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  async function verify() {
    if (saving) return;
    setSaving(true); setError("");
    try {
      const response = await fetch("/api/oauth/2fa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ "2fa_code": code }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Verification failed");
      window.location.href = "/admin";
    } catch (err) { setError(err instanceof Error ? err.message : "Verification failed"); }
    finally { setSaving(false); }
  }
  return <Flex direction="column" gap="3" p="5" className="max-w-md mx-auto mt-16">
    <Text size="6" weight="bold">{t("login.two_factor")}</Text>
    <Text color="gray">{t("account.2fa_otp_input_prompt")}</Text>
    <form onSubmit={(event) => { event.preventDefault(); void verify(); }}>
      <Flex direction="column" gap="3">
        <TextField.Root autoFocus aria-label={t("account.2fa_otp_input_prompt")} autoComplete="one-time-code" inputMode="numeric" placeholder="000000" maxLength={6} value={code} onChange={(event) => setCode(event.target.value)} />
        {error && <Text color="red" role="alert">{error}</Text>}
        <Button type="submit" disabled={saving || !/^\d{6}$/.test(code)}>{t("common.confirm")}</Button>
        <Button type="button" variant="soft" color="gray" onClick={() => { window.location.href = "/"; }}>{t("common.cancel")}</Button>
      </Flex>
    </form>
  </Flex>;
}
