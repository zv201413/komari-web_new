import { Nat64Option } from "@/components/admin/Nat64Option";
import { nat64InstallArgs } from "@/utils/nat64";
import * as React from "react";
import { z } from "zod";
import { schema } from "@/components/admin/NodeTable/schema/node";
import { DataTableRefreshContext } from "@/components/admin/NodeTable/schema/DataTableRefreshContext";
import { Terminal, Trash2, Copy, Download, DollarSign } from "lucide-react";
import { t } from "i18next";
import type { Row } from "@tanstack/react-table";
import { EditDialog } from "./NodeEditDialog";
import { quotePowerShellArg, quoteShellArgs } from "@/utils/shellQuote";
import {
  Button,
  Checkbox,
  Dialog,
  Flex,
  IconButton,
  SegmentedControl,
  Text,
  TextArea,
  TextField,
  Switch,
} from "@radix-ui/themes";
import { toast } from "sonner";

async function removeClient(uuid: string) {
  await fetch(`/api/admin/client/${uuid}/remove`, {
    method: "POST",
  });
}

type InstallOptions = {
  nat64: boolean;
  disableWebSsh: boolean;
  cgroupCPU: boolean;
  disableAutoUpdate: boolean;
  ignoreUnsafeCert: boolean;
  checkNatType: boolean;
  ghproxy: string;
  dir: string;
  serviceName: string;
};

type Platform = "linux" | "windows" | "macos";

export function ActionsCell({ row }: { row: Row<z.infer<typeof schema>> }) {
  const refreshTable = React.useContext(DataTableRefreshContext);
  const [removing, setRemoving] = React.useState(false);
  const [selectedPlatform, setSelectedPlatform] =
    React.useState<Platform>("linux");
  const [installOptions, setInstallOptions] = React.useState<InstallOptions>({
    nat64: true,
    disableWebSsh: false,
 cgroupCPU: false,
    disableAutoUpdate: false,
    ignoreUnsafeCert: false,
    checkNatType: false,
    ghproxy: "",
    dir: "",
    serviceName: "",
  });
  const [open, setOpen] = React.useState(false);
  // 前台隐藏开关：初值取节点当前 hidden（新节点默认 false，已设置的反映真实状态）。
  // 与安装选项不同——它不生成命令参数，而是即时调用编辑接口作用于 server 端节点属性。
  const [nodeHidden, setNodeHidden] = React.useState(
    row.original.hidden ?? false
  );

  const generateCommand = () => {
    const host = window.location.origin;
    const token = row.original.token ?? "";
    const args: string[] = ["-e", host, "-t", token];
    // 根据安装选项生成参数
    args.push(...nat64InstallArgs(installOptions.nat64, selectedPlatform));
    if (installOptions.cgroupCPU) { args.push("--cgroup-cpu"); }
    if (installOptions.disableWebSsh) {
      args.push("--disable-web-ssh");
    }
    if (installOptions.disableAutoUpdate) {
      args.push("--disable-auto-update");
    }
    if (installOptions.ignoreUnsafeCert) {
      args.push("--ignore-unsafe-cert");
    }
    if (installOptions.checkNatType) {
      args.push("--check-nat-type");
    }
    const ghproxy = installOptions.ghproxy.trim();
    if (ghproxy) {
      const finalGhproxy = ghproxy.startsWith("http")
        ? ghproxy
        : `http://${ghproxy}`;
      args.push(`--install-ghproxy`);
      args.push(finalGhproxy);
    }
    const installDir = installOptions.dir.trim();
    if (installDir) {
      args.push(`--install-dir`);
      args.push(installDir);
    }
    const serviceName = installOptions.serviceName.trim();
    if (serviceName) {
      args.push(`--install-service-name`);
      args.push(serviceName);
    }

    let finalCommand = "";
    switch (selectedPlatform) {
      case "linux":
        finalCommand =
          `(command -v curl >/dev/null 2>&1 && curl -sL https://raw.githubusercontent.com/zv201413/komari-agent_new/refs/heads/main/install.sh || wget -qO- https://raw.githubusercontent.com/zv201413/komari-agent_new/refs/heads/main/install.sh) | bash -s -- ` +
          quoteShellArgs(args);
        break;
      case "windows":
        finalCommand =
          `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ` +
          `"iwr 'https://raw.githubusercontent.com/zv201413/komari-agent_new/refs/heads/main/install.ps1'` +
          ` -UseBasicParsing -OutFile 'install.ps1'; &` +
          ` '.\\install.ps1'`;
        args.forEach((arg) => {
          finalCommand += ` ${quotePowerShellArg(arg)}`;
        });
        finalCommand += `"`;
        break;
      case "macos":
        finalCommand =
            `bash <(curl -sL https://raw.githubusercontent.com/zv201413/komari-agent_new/refs/heads/main/install.sh) ` +
            quoteShellArgs(args);
        break;
    }
    return finalCommand;
  };

  const copyToClipboard = async (text: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "absolute";
        textArea.style.left = "-999999px";
        document.body.prepend(textArea);
        textArea.select();
        try {
          document.execCommand("copy");
        } catch (error) {
          console.error(error);
        } finally {
          textArea.remove();
        }
      }
      toast.success(t("copy_success", "已复制到剪贴板"));
    } catch (err) {
      console.error("Failed to copy text: ", err);
    } finally {
      setOpen(false);
    }
  };

  // 切换"前台隐藏"：复用编辑接口（与 NodeEditDialog 同一 body 形态，按字段更新，
  // 不会覆盖未提交的 group/tags/traffic_limit）。即时生效，失败回滚开关。
  const updateNodeHidden = async (hidden: boolean) => {
    setNodeHidden(hidden);
    try {
      const res = await fetch(
        `/api/admin/client/${row.original.uuid}/edit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: row.original.name,
            token: row.original.token ?? "",
            remark: row.original.remark ?? "",
            public_remark: row.original.public_remark ?? "",
            hidden,
          }),
        }
      );
      if (res.status === 200) {
        toast.success(t("admin.nodeEdit.saveSuccess", "保存成功"));
        refreshTable?.();
      } else {
        toast.error(t("admin.nodeEdit.saveError", "保存失败"));
        setNodeHidden(!hidden);
      }
    } catch {
      toast.error(t("admin.nodeEdit.saveError", "保存失败"));
      setNodeHidden(!hidden);
    }
  };

  return (
    <div className="flex gap-3 justify-center">
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger>
          <IconButton variant="ghost">
            <Download className="p-1" />
          </IconButton>
        </Dialog.Trigger>
        <Dialog.Content>
          <Dialog.Title>
            {t("admin.nodeTable.installCommand", "一键部署指令")}
          </Dialog.Title>
          <div className="flex flex-col gap-4">
            <SegmentedControl.Root
              value={selectedPlatform}
              onValueChange={(value) => setSelectedPlatform(value as Platform)}
            >
              <SegmentedControl.Item value="linux">Linux</SegmentedControl.Item>
              <SegmentedControl.Item value="windows">
                Windows
              </SegmentedControl.Item>
              <SegmentedControl.Item value="macos">macOS</SegmentedControl.Item>
            </SegmentedControl.Root>

            <Flex direction="column" gap="2">
              <label className="text-base font-bold">
                {t("admin.nodeTable.installOptions", "安装选项")}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <Flex gap="2" align="center"><label className="flex items-center gap-2 text-sm"><Checkbox checked={installOptions.cgroupCPU} onCheckedChange={(value) => setInstallOptions((prev) => ({ ...prev, cgroupCPU: Boolean(value) }))} />{t("admin.nodeTable.cgroupCPU", "容器 CPU 统计（PVE / LXC）")}</label></Flex>
              <Flex gap="2">
                  <Checkbox
                    checked={installOptions.disableWebSsh}
                    onCheckedChange={(checked) => {
                      setInstallOptions((prev) => ({
                        ...prev,
                        disableWebSsh: Boolean(checked),
                      }));
                    }}
                  />
                  <label
                    className="text-sm font-normal"
                    onClick={() => {
                      setInstallOptions((prev) => ({
                        ...prev,
                        disableWebSsh: !prev.disableWebSsh,
                      }));
                    }}
                  >
                    {t("admin.nodeTable.disableWebSsh", "禁用 WebSSH")}
                  </label>
                </Flex>
                <Flex gap="2">
                  <Checkbox
                    checked={installOptions.disableAutoUpdate}
                    onCheckedChange={(checked) => {
                      setInstallOptions((prev) => ({
                        ...prev,
                        disableAutoUpdate: Boolean(checked),
                      }));
                    }}
                  ></Checkbox>
                  <label
                    className="text-sm font-normal"
                    onClick={() => {
                      setInstallOptions((prev) => ({
                        ...prev,
                        disableAutoUpdate: !prev.disableAutoUpdate,
                      }));
                    }}
                  >
                    {t("admin.nodeTable.disableAutoUpdate", "禁用自动更新")}
                  </label>
                </Flex>
                <Flex gap="2">
                  <Checkbox
                    checked={installOptions.ignoreUnsafeCert}
                    onCheckedChange={(checked) => {
                      setInstallOptions((prev) => ({
                        ...prev,
                        ignoreUnsafeCert: Boolean(checked),
                      }));
                    }}
                  />
                  <label
                    className="text-sm font-normal"
                    onClick={() => {
                      setInstallOptions((prev) => ({
                        ...prev,
                        ignoreUnsafeCert: !prev.ignoreUnsafeCert,
                      }));
                    }}
                  >
                    {t("admin.nodeTable.ignoreUnsafeCert", "忽略不安全证书")}
                  </label>
                </Flex>
                <Flex gap="2" align="center">
                  <Switch
                    checked={installOptions.checkNatType}
                    onCheckedChange={(checked) => {
                      setInstallOptions((prev) => ({
                        ...prev,
                        checkNatType: Boolean(checked),
                      }));
                    }}
                  />
                  <label
                    className="text-sm font-normal"
                    onClick={() => {
                      setInstallOptions((prev) => ({
                        ...prev,
                        checkNatType: !prev.checkNatType,
                      }));
                    }}
                  >
                    {t("admin.nodeTable.checkNatType", "检查 NAT 类型")}
                  </label>
                </Flex>
              </div>
              <Flex direction="column" gap="1" className="mt-1">
                <Flex gap="2" align="center">
                  <Switch
                    checked={nodeHidden}
                    onCheckedChange={(checked) =>
                      updateNodeHidden(Boolean(checked))
                    }
                  />
                  <label
                    className="text-sm font-normal"
                    onClick={() => updateNodeHidden(!nodeHidden)}
                  >
                    {t("admin.nodeEdit.hidden", "前台隐藏（仅管理员可见）")}
                  </label>
                </Flex>
                <Text size="1" color="gray">
                  {t(
                    "admin.nodeTable.hiddenTip",
                    "勾选后该节点将从公共面板隐藏，仅登录管理员可见（立即生效）"
                  )}
                </Text>
              </Flex>
              <Flex direction="column" gap="2">
                <label className="text-sm font-bold">
                  {t("admin.nodeTable.ghproxy", "GitHub 代理")}
                </label>
                <TextField.Root
                  placeholder={t(
                    "admin.nodeTable.ghproxy_placeholder",
                    "GitHub 代理，为空则不使用代理"
                  )}
                  onChange={(e) =>
                    setInstallOptions((prev) => ({
                      ...prev,
                      ghproxy: e.target.value,
                    }))
                  }
                ></TextField.Root>
                <label className="text-sm font-bold">
                  {t("admin.nodeTable.install_dir", "安装目录")}
                </label>
                <TextField.Root
                  placeholder={t(
                    "admin.nodeTable.install_dir_placeholder",
                    "安装目录，为空则使用默认目录(/opt/komari-agent)"
                  )}
                  onChange={(e) =>
                    setInstallOptions((prev) => ({
                      ...prev,
                      dir: e.target.value,
                    }))
                  }
                ></TextField.Root>
                <label className="text-sm font-bold">
                  {t("admin.nodeTable.serviceName", "服务名称")}
                </label>
                <TextField.Root
                  placeholder={t(
                    "admin.nodeTable.serviceName_placeholder",
                    "服务名称，为空则使用默认名称(komari-agent)"
                  )}
                  onChange={(e) =>
                    setInstallOptions((prev) => ({
                      ...prev,
                      serviceName: e.target.value,
                    }))
                  }
                ></TextField.Root>
              </Flex>
            </Flex>
            <Flex direction="column" gap="2">
              <label className="text-base font-bold">
                {t("admin.nodeTable.generatedCommand", "生成的指令")}
              </label>
              <div className="relative">
                <Nat64Option enabled={installOptions.nat64} onChange={(nat64) => setInstallOptions((prev) => ({ ...prev, nat64 }))} />
                <TextArea
                  disabled
                  className="w-full"
                  style={{ minHeight: "80px" }}
                  value={generateCommand()}
                />
              </div>
            </Flex>
            <Flex justify="center">
              <Dialog.Close>
                <Button
                  style={{ width: "100%" }}
                  onClick={() => copyToClipboard(generateCommand())}
                >
                  <Copy size={16} />
                  {t("copy")}
                </Button>
              </Dialog.Close>
            </Flex>
          </div>
        </Dialog.Content>
      </Dialog.Root>
      <a href={`/terminal?uuid=${row.original.uuid}`} target="_blank">
        <IconButton variant="ghost">
          <Terminal className="p-1" />
        </IconButton>
      </a>
      {/** Edit Button */}
      <EditDialog item={row.original} />
      {/** Edit Money */}
      <Dialog.Root> 
        <Dialog.Trigger>
          <IconButton variant="ghost">
           <DollarSign className="p-1" />
          </IconButton>
        </Dialog.Trigger>
        <Dialog.Content>
          <Dialog.Title>{t("admin.nodeTable.editNodePrice")}</Dialog.Title>
          <label>
            123
          </label>
        </Dialog.Content>
      </Dialog.Root>
      {/** Delete Button */}
      <Dialog.Root>
        <Dialog.Trigger>
          <IconButton variant="ghost" color="red" className="text-destructive">
            <Trash2 className="p-1" />
          </IconButton>
        </Dialog.Trigger>
        <Dialog.Content>
          <Dialog.Title>{t("admin.nodeTable.confirmDelete")}</Dialog.Title>
          <Dialog.Description>
            {t("admin.nodeTable.cannotUndo")}
          </Dialog.Description>
          <Flex gap="2" justify={"end"}>
            <Dialog.Close>
              <Button variant="soft">{t("admin.nodeTable.cancel")}</Button>
            </Dialog.Close>
            <Dialog.Close>
              <Button
                disabled={removing}
                data-enter-submit
                color="red"
                onClick={async () => {
                  setRemoving(true);
                  await removeClient(row.original.uuid);
                  setRemoving(false);
                  if (refreshTable) refreshTable();
                }}
              >
                {removing
                  ? t("admin.nodeTable.deleting")
                  : t("admin.nodeTable.confirm")}
              </Button>
            </Dialog.Close>
          </Flex>
        </Dialog.Content>
      </Dialog.Root>
    </div>
  );
}

