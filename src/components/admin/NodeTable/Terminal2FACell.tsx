import React from "react";
import { Button, Dialog, Flex, Switch, Text, TextField } from "@radix-ui/themes";
import { useTranslation } from "react-i18next";
import { useAccount } from "@/contexts/AccountContext";
import { toast } from "sonner";

export function Terminal2FACell({ node, onSaved }: {
  node: { uuid: string; name: string; terminal_2fa_required?: boolean };
  onSaved?: (required: boolean) => void;
}) {
  const { t } = useTranslation();
  const { account } = useAccount();
  const [required, setRequired] = React.useState(Boolean(node.terminal_2fa_required));
  const [saving, setSaving] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [code, setCode] = React.useState("");
  React.useEffect(() => setRequired(Boolean(node.terminal_2fa_required)), [node.terminal_2fa_required]);
  async function save(value: boolean) {
    if (saving) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/client/${encodeURIComponent(node.uuid)}/terminal-policy`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-2FA-Code": code },
        body: JSON.stringify({ required: value }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to save terminal policy");
      setRequired(value); onSaved?.(value); setOpen(false); setCode("");
      toast.success(t("settings.settings_saved", "保存成功"));
    } catch (error) { toast.error(error instanceof Error ? error.message : t("common.error")); }
    finally { setSaving(false); }
  }
  return <>
    <Flex gap="2" align="center" className="whitespace-nowrap">
      <Switch checked={required} disabled={saving || !account} aria-label={`${node.name} ${t("terminal.policy.title", "终端二次验证")}`}
        onCheckedChange={(value) => {
          if (value && !account?.["2fa_enabled"]) { toast.error(t("terminal.policy.setup", "请先在账户设置中配置身份验证器")); return; }
          if (!value && account?.["2fa_enabled"]) { setCode(""); setOpen(true); }
          else { void save(value); }
        }} />
      <Text size="1" color={required ? "violet" : "gray"}>{required ? t("terminal.policy.enabled", "已开启") : t("terminal.policy.disabled", "已关闭")}</Text>
    </Flex>
    <Dialog.Root open={open} onOpenChange={(value) => { if (!saving) setOpen(value); }}>
      <Dialog.Content maxWidth="420px">
        <Dialog.Title>{t("terminal.policy.disable", "关闭此节点的终端二次验证")}</Dialog.Title>
        <Dialog.Description>{node.name} · {t("terminal.policy.disable_hint", "验证一次后关闭；之后进入此节点终端无需验证码。")}</Dialog.Description>
        <form onSubmit={(event) => { event.preventDefault(); void save(false); }}>
          <Flex direction="column" gap="3" mt="3">
            <TextField.Root aria-label={t("account.2fa_otp_input_prompt")} autoFocus autoComplete="one-time-code" inputMode="numeric" maxLength={6}
              placeholder="000000" value={code} disabled={saving} onChange={(event) => setCode(event.target.value)} />
            <Flex justify="end" gap="2"><Button type="button" variant="soft" color="gray" disabled={saving} onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
              <Button type="submit" disabled={saving || !/^\d{6}$/.test(code)}>{t("common.confirm")}</Button></Flex>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  </>;
}
