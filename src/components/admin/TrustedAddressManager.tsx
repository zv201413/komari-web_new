import React from "react";
import { Badge, Button, Dialog, Flex, IconButton, Text, TextField } from "@radix-ui/themes";
import { Globe, RefreshCw, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useAccount } from "@/contexts/AccountContext";
import { SettingCardLabel } from "./SettingCard";

type Domain = { domain: string; ipv4: string[]; ipv6: string[]; confirmed_at?: string };
type Preview = Domain & { token: string };
type Action = { kind: "ip-add" | "ip-remove" | "domain-confirm" | "domain-remove"; target: string; preview?: Preview; previous?: Domain };

async function requestJSON(url: string, body?: unknown) {
  const response = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok || data.status !== "success") throw new Error(data.message || "Request failed");
  return data;
}

function Addresses({ item }: { item: Domain }) {
  const { t } = useTranslation();
  return <Flex direction="column" gap="2" className="min-w-0">
    {(["ipv4", "ipv6"] as const).map((family) => <Flex key={family} gap="2" align="start">
      <Badge color={family === "ipv4" ? "green" : "violet"}>{family === "ipv4" ? "IPv4" : "IPv6"}</Badge>
      <Text size="2" className="font-mono break-all">{item[family].length ? item[family].join(" · ") : t("settings.trusted_domains.no_records", "无记录")}</Text>
    </Flex>)}
  </Flex>;
}

export default function TrustedAddressManager() {
  const { t } = useTranslation();
  const { account } = useAccount();
  const [ips, setIPs] = React.useState<string[]>([]);
  const [domains, setDomains] = React.useState<Domain[]>([]);
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [action, setAction] = React.useState<Action | null>(null);
  const [code, setCode] = React.useState("");
  const requiresOTP = Boolean(account?.["2fa_enabled"]) && (action?.kind === "ip-add" || action?.kind === "domain-confirm");
  const load = React.useCallback(async () => {
    try {
      const [ipData, domainData] = await Promise.all([requestJSON("/api/admin/trusted-ips"), requestJSON("/api/admin/trusted-domains")]);
      setIPs(ipData.data.trusted_ips ?? []); setDomains(domainData.data ?? []);
    } catch (error) { toast.error(error instanceof Error ? error.message : t("common.error")); }
    finally { setLoading(false); }
  }, [t]);
  React.useEffect(() => { void load(); }, [load]);
  function show(next: Action) { setCode(""); setAction(next); }
  async function resolve(target: string, previous?: Domain) {
    if (saving) return;
    setSaving(true);
    try {
      const data = await requestJSON("/api/admin/trusted-domains/resolve", { domain: target });
      show({ kind: "domain-confirm", target: data.data.domain, preview: data.data, previous });
    } catch (error) { toast.error(error instanceof Error ? error.message : t("common.error")); }
    finally { setSaving(false); }
  }
  function add() {
    const target = input.trim();
    if (!target) return;
    if (target.includes(":") || /^\d+\.\d+\.\d+\.\d+$/.test(target)) show({ kind: "ip-add", target });
    else void resolve(target);
  }
  async function confirm() {
    if (!action || saving || (requiresOTP && !/^\d{6}$/.test(code))) return;
    setSaving(true);
    try {
      switch (action.kind) {
        case "ip-add": await requestJSON("/api/admin/trusted-ips/add", { ip: action.target, "2fa_code": code }); break;
        case "ip-remove": await requestJSON("/api/admin/trusted-ips/remove", { ip: action.target }); break;
        case "domain-confirm": await requestJSON("/api/admin/trusted-domains/confirm", { token: action.preview?.token, "2fa_code": code }); break;
        case "domain-remove": await requestJSON("/api/admin/trusted-domains/remove", { domain: action.target }); break;
      }
      setAction(null); setCode(""); setInput(""); await load(); toast.success(t("settings.settings_saved", "保存成功"));
    } catch (error) { toast.error(error instanceof Error ? error.message : t("common.error")); }
    finally { setSaving(false); }
  }
  const removing = action?.kind === "ip-remove" || action?.kind === "domain-remove";
  return <Flex direction="column" gap="3" className="w-full min-w-0">
    <SettingCardLabel>{t("settings.trusted_domains.title", "信任 IP / 域名")}</SettingCardLabel>
    <Text size="2" color="gray">{t("settings.trusted_domains.description", "域名先解析并展示 IPv4 / IPv6，确认后加入登录信任。DNS 地址变化时重新解析并确认更新。仍需账号密码登录。")}</Text>
    <form onSubmit={(event) => { event.preventDefault(); add(); }}>
      <Flex gap="2" wrap="wrap">
        <TextField.Root aria-label={t("settings.trusted_domains.input", "IP 或域名")} placeholder={t("settings.trusted_domains.placeholder", "输入 IP 或域名，例如 node.example.com")}
          value={input} disabled={saving} onChange={(event) => setInput(event.target.value)} className="flex-1 min-w-[180px]" />
        <Button type="submit" disabled={saving || !input.trim() || !account}>{t("settings.trusted_domains.resolve", "解析并添加")}</Button>
      </Flex>
    </form>
    {loading ? <Text size="2" color="gray">{t("common.loading")}</Text> : <>
      {domains.map((item) => <Flex key={item.domain} direction="column" gap="3" p="3" className="border rounded-md min-w-0" style={{ borderColor: "var(--gray-a5)" }}>
        <Flex justify="between" gap="2" align="center" wrap="wrap">
          <Flex align="center" gap="2" className="min-w-0"><Globe size={16} /><Text size="2" weight="medium" className="break-all">{item.domain}</Text><Badge>{t("settings.trusted_domains.domain", "域名")}</Badge></Flex>
          <Flex gap="2"><Button size="1" variant="soft" disabled={saving} onClick={() => void resolve(item.domain, item)}><RefreshCw size={14} />{t("settings.trusted_domains.refresh", "重新解析")}</Button>
            <IconButton size="1" variant="soft" color="red" disabled={saving} aria-label={`${t("settings.trusted_ips.remove")} ${item.domain}`} onClick={() => show({ kind: "domain-remove", target: item.domain })}><Trash2 size={14} /></IconButton></Flex>
        </Flex>
        <Addresses item={item} />
        <Text size="1" color="gray">{t("settings.trusted_domains.confirmed", "已确认的解析地址")} · {item.confirmed_at ? new Date(item.confirmed_at).toLocaleString() : ""}</Text>
      </Flex>)}
      {ips.map((ip) => <Flex key={ip} justify="between" align="center" gap="2" p="3" className="border rounded-md" style={{ borderColor: "var(--gray-a5)" }}>
        <Text size="2" className="font-mono break-all">{ip}</Text><IconButton variant="soft" color="red" size="1" disabled={saving} aria-label={`${t("settings.trusted_ips.remove")} ${ip}`} onClick={() => show({ kind: "ip-remove", target: ip })}><Trash2 size={14} /></IconButton>
      </Flex>)}
      {ips.length + domains.length === 0 && <Text size="2" color="gray">{t("settings.trusted_ips.empty")}</Text>}
    </>}
    <Dialog.Root open={Boolean(action)} onOpenChange={(value) => { if (!value && !saving) setAction(null); }}>
      <Dialog.Content maxWidth="520px">
        <Dialog.Title>{removing ? t("settings.trusted_ips.remove") : action?.previous ? t("settings.trusted_domains.update", "确认更新域名地址") : t("settings.trusted_domains.confirm", "确认添加信任地址")}</Dialog.Title>
        <Dialog.Description>{action?.target}</Dialog.Description>
        <form onSubmit={(event) => { event.preventDefault(); void confirm(); }}>
          <Flex direction="column" gap="3" mt="3">
            {action?.previous && <><Text size="2" color="gray">{t("settings.trusted_domains.old", "当前地址")}</Text><Addresses item={action.previous} /><Text size="2" weight="medium">{t("settings.trusted_domains.new", "本次解析地址")}</Text></>}
            {action?.preview && <Addresses item={action.preview} />}
            <Text size="1" color="gray">{removing ? t("settings.trusted_domains.remove_hint", "仅撤销此条目的信任；相同 IP 的其他授权来源继续生效。") : t("settings.trusted_domains.confirm_hint", "仅信任本次确认的地址；解析结果不自动跟随 DNS 变化。")}</Text>
            {requiresOTP && <TextField.Root autoFocus autoComplete="one-time-code" inputMode="numeric" maxLength={6} aria-label={t("account.2fa_otp_input_prompt")} placeholder="000000" value={code} disabled={saving} onChange={(event) => setCode(event.target.value)} />}
            <Flex justify="end" gap="2"><Button type="button" variant="soft" color="gray" disabled={saving} onClick={() => setAction(null)}>{t("common.cancel")}</Button>
              <Button type="submit" disabled={saving || (requiresOTP && !/^\d{6}$/.test(code))}>{t("common.confirm")}</Button></Flex>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  </Flex>;
}
