import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import type { CSSProperties } from "react";
import { Terminal } from "@xterm/xterm";
import type { ITerminalOptions } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { SearchAddon } from "@xterm/addon-search";
import "@xterm/xterm/css/xterm.css";
import "./Terminal.css";
import {
  AlertDialog,
  Button,
  Callout,
  Dialog,
  Flex,
  IconButton,
  Select,
  Text,
  TextField,
  Theme,
} from "@radix-ui/themes";


import { useTranslation } from "react-i18next";
import { Cross1Icon } from "@radix-ui/react-icons";
import { TablerAlertTriangleFilled } from "../../components/Icones/Tabler";
import CommandClipboardPanel from "@/pages/terminal/CommandClipboard";
import { connectTerminal, type TerminalConnection } from "./connection";
import { Toaster } from "@/components/ui/sonner";
import { TerminalContext } from "@/contexts/TerminalContext";
import {
  isTransparentBackground,
  defaultXtermjsSettings,
  type XtermjsSettings,
  useXtermjsSettings,
} from "@/hooks/useXtermjsSettings";
import { motion } from "framer-motion";
import throttle from "lodash/throttle";
import { toast } from "sonner";
interface TerminalAreaProps {
  terminalRef: React.RefObject<HTMLDivElement | null>;
  toggleClipboard: () => void;
  copySelection: () => void;
  width: number | string;
  isOpen: boolean;
  appearance: CSSProperties;
}
const TerminalArea: React.FC<TerminalAreaProps> = ({
  terminalRef,
  toggleClipboard,
  copySelection,
  width,
  isOpen,
  appearance,
}) => {
  const { t } = useTranslation();
  return (
    <div
      className="terminal-page relative flex justify-center flex-col h-full min-w-128"
      style={{ width, ...appearance }}
    >
      <Flex justify="between" align="center" gap="3" className="shrink-0 px-3 py-2">
        <span className="text-xs text-gray-400">
          {t("terminal.selection_hint", "Shift＋拖选（macOS：Option）")}
        </span>
        <Button
          type="button"
          size="1"
          variant="soft"
          onMouseDown={(event) => event.preventDefault()}
          onClick={copySelection}
        >
          {t("terminal.copy_selection", "复制选区")}
        </Button>
      </Flex>
      <div className="terminal-xterm-host m-0 w-full flex-1 min-h-0">
        <div ref={terminalRef} className="h-full w-full" />
      </div>
      <div
        className="absolute right-0 top-1/2 transform -translate-y-1/2 flex items-center justify-center bg-accent-4 hover:bg-accent-6 text-white cursor-pointer rounded-l-full w-6 h-12 z-20"
        onClick={toggleClipboard}
      >
        {isOpen ? ">" : "<"}
      </div>
    </div>
  );
};

const Divider: React.FC<{
  onMouseDown: (e: React.MouseEvent | React.TouchEvent) => void;
}> = ({ onMouseDown }) => (
  <div
    className="h-full bg-accent-2 cursor-col-resize hover:bg-accent-4"
    style={{ width: 8 }}
    onMouseDown={onMouseDown}
    onTouchStart={onMouseDown}
  />
);

const ClipboardPanel: React.FC = () => (
  <div className="h-screen p-2 min-w-64" style={{ flex: 1 }}>
    <CommandClipboardPanel className="h-full w-full" />
  </div>
);

interface SudoAuthDialogProps {
  nodeUUID: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onVerified: () => void;
}

const SudoAuthDialog: React.FC<SudoAuthDialogProps> = ({
  nodeUUID,
  open,
  onOpenChange,
  onVerified,
}) => {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [duration, setDuration] = useState("");
  const [durationUnit, setDurationUnit] = useState("m");
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState("");
  const durationSeconds = Number(duration) * (durationUnit === "h" ? 3600 : 60);
  const durationValid = duration === "" || (
    /^[0-9]+$/.test(duration) && Number.isSafeInteger(Number(duration)) &&
    durationSeconds > 0 && durationSeconds <= 9223372036
  );

  const handleVerify = async () => {
    if (verifying || code.length !== 6 || !durationValid) return;
    setVerifying(true);
    setError("");
    try {
      const res = await fetch("/api/admin/sudo-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          "2fa_code": code,
          duration: duration === "" ? "always" : `${duration}${durationUnit}`,
          uuid: nodeUUID,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.message ||
            t("terminal.sudo_invalid_code", "Invalid or expired code")
        );
      }
      onOpenChange(false);
      onVerified();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : t("terminal.sudo_invalid_code", "Invalid or expired code")
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Trigger>
        <button style={{ display: "none" }} />
      </AlertDialog.Trigger>
      <AlertDialog.Content maxWidth="450px">
        <AlertDialog.Title>
          {t("terminal.sudo_title", "需要 2FA 验证")}
        </AlertDialog.Title>
        <AlertDialog.Description size="2">
          {t(
            "terminal.sudo_description",
            "打开终端前需要验证您的二步验证身份。"
          )}
        </AlertDialog.Description>
        <form onSubmit={(event) => {
          event.preventDefault();
          void handleVerify();
        }}>
        <Flex direction="column" gap="3" mt="3">
          <TextField.Root
            placeholder={t(
              "terminal.sudo_code_placeholder",
              "6 位验证码"
            )}
            maxLength={6}
            autoComplete="one-time-code"
            inputMode="numeric"
            disabled={verifying}
            value={code}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              setCode(e.target.value.replace(/\s/g, ""))
            }
          />
          <Flex direction="column" gap="1">
            <Text as="label" htmlFor="sudo-trust-duration" size="2" weight="bold">
              {t("terminal.sudo_duration_label")}
            </Text>
            <Flex gap="2">
              <TextField.Root
                id="sudo-trust-duration"
                type="number"
                min={1}
                step={1}
                max={Math.floor(9223372036 / (durationUnit === "h" ? 3600 : 60))}
                placeholder={t("terminal.sudo_duration_placeholder")}
                aria-describedby="sudo-trust-duration-help"
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
                disabled={verifying}
                style={{ flex: 1, minWidth: 0 }}
              />
              <Select.Root value={durationUnit} onValueChange={setDurationUnit} disabled={verifying}>
                <Select.Trigger aria-label={t("terminal.sudo_duration_unit")} />
                <Select.Content>
                  <Select.Item value="m">{t("terminal.sudo_duration_minutes")}</Select.Item>
                  <Select.Item value="h">{t("terminal.sudo_duration_hours")}</Select.Item>
                </Select.Content>
              </Select.Root>
            </Flex>
            <Text id="sudo-trust-duration-help" size="1" color="gray">
              {t("terminal.sudo_duration_help")}
            </Text>
          </Flex>
          {error && (
            <Callout.Root color="red" size="1">
              <Callout.Text>{error}</Callout.Text>
            </Callout.Root>
          )}
        </Flex>
        <Flex gap="3" mt="4" justify="end">
          <AlertDialog.Cancel>
            <Button type="button" variant="soft" color="gray">
              {t("cancel")}
            </Button>
          </AlertDialog.Cancel>
          <Button data-enter-submit
            variant="solid"
            color="violet"
            type="submit"
            disabled={verifying || code.length !== 6 || !durationValid}
            loading={verifying}
          >
            {t("terminal.sudo_verify_button", "验证")}
          </Button>
        </Flex>
        </form>
      </AlertDialog.Content>
    </AlertDialog.Root>
  );
};

const TerminalPage = () => {
  const {
    settings,
    loading: settingsLoading,
    error: settingsError,
  } = useXtermjsSettings();
  const terminalRef = useRef<HTMLDivElement>(null);
  const terminalInstance = useRef<Terminal | null>(null);
  const wsRef = useRef<TerminalConnection | null>(null);
  const resolvedSettingsRef = useRef<XtermjsSettings>(defaultXtermjsSettings);
  const initializedUuidRef = useRef<string | null>(null);
  const params = new URLSearchParams(window.location.search);
  const uuid = params.get("uuid");
  const [t] = useTranslation();
  const disconnectMessageRef = useRef(t("terminal.disconnect"));
  const firstBinary = useRef(false);
  const [isClipboardOpen, setIsClipboardOpen] = useState(false);
  const [leftWidth, setLeftWidth] = useState<number>(window.innerWidth * 0.7);
  const draggingRef = useRef(false);
  const fitAddonRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [callout, setCallout] = useState(
    window.location.protocol !== "https:"
  );
  const [settingsResolved, setSettingsResolved] = useState(false);
  const [settingsResolutionError, setSettingsResolutionError] =
    useState<Error | null>(null);
  const [appearance, setAppearance] = useState<CSSProperties>({});
  const [twoFaEnabled, setTwoFaEnabled] = useState(false);
  const [twoFaResolved, setTwoFaResolved] = useState(false);
  const [otpCode, setOtpCode] = useState<string | null>(null);
  const [otpDialogOpen, setOtpDialogOpen] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [showSudoDialog, setShowSudoDialog] = useState(false);
  const [sudoVerified, setSudoVerified] = useState(false);

  const copySelection = useCallback(async () => {
    const term = terminalInstance.current;
    const text = term?.getSelection();
    if (!term || !text) {
      toast.info(t("terminal.select_to_copy", "请先选中文字；OpenCode 等全屏程序中按住 Shift 拖选（macOS 用 Option）。"));
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // HTTP sites and browsers denying Clipboard API access can still copy
      // through the browser's native copy event under a user gesture.
    }
    if (terminalInstance.current !== term) return;
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.cssText = "position:fixed;left:-9999px;top:0";
    document.body.appendChild(textarea);
    textarea.select();
    try {
      if (!document.execCommand("copy")) throw new Error("Copy denied");
    } catch {
      toast.error(t("terminal.copy_failed", "复制失败，请允许浏览器访问剪贴板，或按 Ctrl/Shift＋右键使用浏览器菜单复制。"));
    } finally {
      textarea.remove();
      if (terminalInstance.current === term) term.focus();
    }
  }, [t]);

  useEffect(() => {
    fetch("/api/me")
      .then((response) => response.json())
      .then((data) => {
        setTwoFaEnabled(Boolean(data?.["2fa_enabled"]));
      })
      .catch(() => {
        setTwoFaEnabled(false);
      })
      .finally(() => {
        setTwoFaResolved(true);
      });
  }, []);

  useEffect(() => {
    if (settingsLoading || settingsResolved) {
      return;
    }

    const resolvedSettings = settingsError
      ? defaultXtermjsSettings
      : settings;

    resolvedSettingsRef.current = resolvedSettings;
    setAppearance({
      "--xterm-padding": `${resolvedSettings.terminalPadding}px`,
    } as CSSProperties);
    setSettingsResolutionError(settingsError);
    setSettingsResolved(true);
  }, [settings, settingsError, settingsLoading, settingsResolved]);

  useEffect(() => {
    disconnectMessageRef.current = t("terminal.disconnect");
  }, [t]);

  // 使用 useCallback 确保 resizeTerminal 引用稳定
  const resizeTerminal = useCallback(() => {
    fitAddonRef.current?.fit();
    const term = terminalInstance.current;
    const ws = wsRef.current;
    if (term && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: "resize",
          cols: term.cols,
          rows: term.rows,
        })
      );
    }
  }, []);

  const startDragging = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.preventDefault();
      draggingRef.current = true;
      document.body.style.userSelect = "none";
    },
    []
  );

  const stopDragging = useCallback(() => {
    if (draggingRef.current) {
      draggingRef.current = false;
      document.body.style.userSelect = "";
      resizeTerminal();
    }
  }, [resizeTerminal]);

  // 限制resize onMouseMove 调用频率
  const onMouseMove = useMemo(
    () =>
      throttle((e: MouseEvent | TouchEvent) => {
        if (!draggingRef.current || !containerRef.current) return;

        const containerRect = containerRef.current.getBoundingClientRect();
        let clientX: number;

        if (e instanceof MouseEvent) {
          clientX = e.clientX;
        } else {
          clientX = e.touches[0].clientX;
        }

        const newLeftWidth = clientX - containerRect.left;
        const minWidth = 300;
        const maxWidth = containerRect.width - 300;

        if (newLeftWidth >= minWidth && newLeftWidth <= maxWidth) {
          setLeftWidth(newLeftWidth);
        }
      }, 1000 / 60), // （60fps）
    []
  );

  useEffect(() => {
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", stopDragging);
    document.addEventListener("touchmove", onMouseMove);
    document.addEventListener("touchend", stopDragging);

    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", stopDragging);
      document.removeEventListener("touchmove", onMouseMove);
      document.removeEventListener("touchend", stopDragging);
      onMouseMove.cancel(); // 清理 throttle
    };
  }, [onMouseMove, stopDragging]);

  useEffect(() => {
    if (uuid === null) {
      window.location.href = "/";
      return;
    }
    fetch("./api/admin/client/list")
      .then((res) => res.json())
      .then((data) => {
        if (data.length === 0) {
          alert(t("terminal.no_active_connection"));
        }
        const client = data.find(
          (item: { uuid: string }) => item.uuid === uuid
        );
        document.title = `${t("terminal.title")} - ${
          client?.name || t("terminal.title")
        }`;
      });
  }, [t, uuid]);

  // Sudo preflight checks a grant for this exact node and browser login session.
  // Each server has an independent cookie path and trust period.
  useEffect(() => {
    if (uuid === null) return;
    setSudoVerified(false);
    setShowSudoDialog(false);
    let active = true;
    fetch(`/api/admin/client/${encodeURIComponent(uuid)}/sudo-check`, { cache: "no-store" })
      .then((r) => {
        if (!active) return;
        if (r.ok) {
          setSudoVerified(true);
        } else {
          setShowSudoDialog(true);
        }
      })
      .catch(() => { if (active) setShowSudoDialog(true); });
    return () => { active = false; };
  }, [uuid]);

  // Connection effect - waits for OTP if 2FA is enabled
  useEffect(() => {
    if (!settingsResolved || !twoFaResolved || uuid === null || !terminalRef.current) return;
    if (initializedUuidRef.current === uuid) return;
    if (!sudoVerified) return; // 等待 sudo 2FA 验证通过

    initializedUuidRef.current = uuid;
    firstBinary.current = false;
    const otpQuery = twoFaEnabled && otpCode ? `?2fa_code=${encodeURIComponent(otpCode)}` : "";


    const snapshot = resolvedSettingsRef.current;
    const terminalOptions: Partial<ITerminalOptions> = {
      cursorBlink: snapshot.terminalOptions.cursorBlink,
      convertEol: snapshot.terminalOptions.convertEol,
      fontFamily: snapshot.terminalOptions.fontFamily,
      fontSize: snapshot.terminalOptions.fontSize,
      macOptionIsMeta: snapshot.terminalOptions.macOptionIsMeta,
      scrollback: snapshot.terminalOptions.scrollback,
    };

    if (snapshot.terminalOptions.theme !== undefined) {
      terminalOptions.theme = snapshot.terminalOptions.theme;
    }
    if (
      snapshot.transparentBackground ||
      isTransparentBackground(snapshot.terminalOptions.theme?.background)
    ) {
      terminalOptions.allowTransparency = true;
    }

    const term = new Terminal(terminalOptions);
    const fitAddon = new FitAddon();
    fitAddonRef.current = fitAddon;
    const webLinksAddon = new WebLinksAddon();
    const searchAddon = new SearchAddon();

    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);
    term.loadAddon(searchAddon);

    term.open(terminalRef.current);
    terminalInstance.current = term;

    const customCssStyle = document.createElement("style");
    customCssStyle.id = "xtermjs-custom-css";
    customCssStyle.textContent = snapshot.customCss;
    document.head.appendChild(customCssStyle);

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            resizeTerminal();
          })
        : null;

    if (resizeObserver && terminalRef.current) {
      resizeObserver.observe(terminalRef.current);
    }

    let isMounted = true;
    let disposed = false;
    let firstBinaryTimeout: ReturnType<typeof setTimeout> | null = null;

    document.fonts?.ready?.then(() => {
      if (isMounted && !disposed) {
        resizeTerminal();
      }
    });

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const baseUrl = `${protocol}//${host}`;
    const ws = connectTerminal(
      `${baseUrl}/api/admin/client/${encodeURIComponent(uuid)}/terminal${otpQuery}`,
      {
        ready: () => {
          toast.dismiss("terminal-reconnecting");
          resizeTerminal();
        },
        output: (data) => {
          if (disposed) return;
          if (data instanceof ArrayBuffer) {
            term.write(new Uint8Array(data));
            if (!firstBinary.current) {
              firstBinary.current = true;
              firstBinaryTimeout = setTimeout(() => {
                if (disposed) return;
                const activeTerm = terminalInstance.current;
                if (activeTerm) {
                  activeTerm.resize(Math.max(1, activeTerm.cols - 1), activeTerm.rows);
                }
                resizeTerminal();
              }, 200);
            }
          } else {
            term.write(data);
          }
        },
        reconnecting: () => {
          toast.info(t("terminal.reconnecting"), { id: "terminal-reconnecting" });
        },
        disconnected: () => {
          toast.dismiss("terminal-reconnecting");
          term.write(`\n ${disconnectMessageRef.current}`);
        },
      }
    );
    wsRef.current = ws;

    const termDataDisposable = term.onData((data) => {
      if (disposed) {
        return;
      }
      if (ws.readyState === WebSocket.OPEN) {
        const encoder = new TextEncoder();
        const uint8Array = encoder.encode(data);
        ws.send(uint8Array);
      }
    });

    const handleResize = () => {
      resizeTerminal();
    };
    window.addEventListener("resize", handleResize);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey) {
        if (e.key === "f" || e.key === "d") {
          searchAddon.findNext("");
          e.preventDefault();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);

    const handleContextMenu = (e: MouseEvent) => {
      if (e.ctrlKey || e.shiftKey) {
        return;
      }
      // xterm draws its selection; window.getSelection() is not its buffer.
      if (term.hasSelection()) {
        e.preventDefault();
        void copySelection();
      } else if (
        ws.readyState === WebSocket.OPEN &&
        term.modes.mouseTrackingMode === "none" &&
        navigator.clipboard?.readText
      ) {
        e.preventDefault();
        term.focus();
        navigator.clipboard.readText().then((text) => {
          if (disposed || ws.readyState !== WebSocket.OPEN) {
            return;
          }
          term.paste(text);
        }).catch(() => {
          if (!disposed) {
            toast.error(t("terminal.paste_failed", "粘贴失败，请按 Ctrl＋Shift＋V 或使用浏览器菜单粘贴。"));
          }
        });
      }
    };

    const terminalElement = term.element!;
    const handleSelectionMouseDown = (event: MouseEvent) => {
      if (event.button === 2 && term.hasSelection()) {
        // A mouse report would clear xterm's selection before contextmenu.
        // Keep selected right-clicks local, including native-menu modifiers.
        event.preventDefault();
        event.stopPropagation();
      }
    };
    terminalElement.addEventListener("mousedown", handleSelectionMouseDown, true);
    terminalElement.addEventListener("contextmenu", handleContextMenu);

    return () => {
      disposed = true;
      isMounted = false;
      toast.dismiss("terminal-reconnecting");
      ws.close();
      resizeObserver?.disconnect();
      if (firstBinaryTimeout !== null) {
        clearTimeout(firstBinaryTimeout);
      }
      termDataDisposable.dispose();
      term.dispose();
      if (customCssStyle.parentNode) {
        customCssStyle.parentNode.removeChild(customCssStyle);
      }
      if (initializedUuidRef.current === uuid) {
        initializedUuidRef.current = null;
      }
      terminalInstance.current = null;
      wsRef.current = null;
      fitAddonRef.current = null;
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("keydown", handleKeyDown);
      terminalElement.removeEventListener("mousedown", handleSelectionMouseDown, true);
      terminalElement.removeEventListener("contextmenu", handleContextMenu);
    };
  }, [settingsResolved, twoFaEnabled, twoFaResolved, otpCode, sudoVerified, uuid, resizeTerminal, t, copySelection]);

  const submitOtp = useCallback(() => {
    if (!otpInput) return;
    setOtpCode(otpInput);
    setOtpDialogOpen(false);
  }, [otpInput]);


  // 移除对 leftWidth 的直接依赖，改用防抖
  useEffect(() => {
    if (!fitAddonRef.current) return;
    const debouncedResize = setTimeout(() => {
      resizeTerminal();
    }, 100);
    return () => clearTimeout(debouncedResize);
  }, [isClipboardOpen, resizeTerminal]);

  const sendCommand = useCallback((cmd: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      const encoder = new TextEncoder();
      ws.send(encoder.encode(cmd + "\r"));
    }
  }, []);

  return (
    <TerminalContext.Provider
      value={{ terminal: terminalInstance.current, sendCommand }}
    >
      <Theme appearance="dark">
        <Toaster theme="dark" />
        {settingsResolutionError ? (
          <div className="absolute left-4 top-4 z-30 max-w-[32rem]">
            <Callout.Root
              color="red"
              size="2"
              className="bg-red-50 backdrop-blur-sm border-2 border-red-800 rounded-lg"
            >
              <Callout.Icon>
                <TablerAlertTriangleFilled className="text-red-700" />
              </Callout.Icon>
              <Callout.Text className="text-red-400 font-medium">
                <Flex align="center" justify="between" gap="3">
                  <span>
                    xterm settings fallback: {settingsResolutionError.message}
                  </span>
                </Flex>
              </Callout.Text>
            </Callout.Root>
          </div>
        ) : null}
        <div className="absolute inset-x-0 top-4 flex justify-center items-center z-30">
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            hidden={!callout}
          >
            <Callout.Root
              color="red"
              size="2"
              className="bg-red-50 backdrop-blur-sm border-2 border-red-800 rounded-lg"
            >
              <Callout.Icon>
                <TablerAlertTriangleFilled className="text-red-700" />
              </Callout.Icon>
              <Callout.Text className="text-red-400 font-medium">
                <Flex align="center" justify="between" gap="3">
                  <span>{t("warn_https")}</span>
                  <IconButton
                    variant="soft"
                    color="red"
                    size="1"
                    className="hover:bg-red-200/50 transition-colors"
                    onClick={() => setCallout(false)}
                  >
                    <Cross1Icon />
                  </IconButton>
                </Flex>
              </Callout.Text>
            </Callout.Root>
          </motion.div>
        </div>
        <Flex className="h-screen w-screen" direction="row" ref={containerRef}>
          <TerminalArea
            terminalRef={terminalRef}
            toggleClipboard={() => setIsClipboardOpen(!isClipboardOpen)}
            copySelection={() => { void copySelection(); }}
            width={isClipboardOpen ? `${leftWidth}px` : "100%"}
            isOpen={isClipboardOpen}
            appearance={appearance}
          />
          {isClipboardOpen && <Divider onMouseDown={startDragging} />}
          {isClipboardOpen && <ClipboardPanel />}
        </Flex>
        <Dialog.Root
          open={otpDialogOpen}
          onOpenChange={(open) => {
            // 阻止在未输入验证码时关闭
            if (!open && otpCode === null) {
              return;
            }
            setOtpDialogOpen(open);
          }}
        >
          <Dialog.Content maxWidth="400px">
            <Dialog.Title>{t("login.two_factor")}</Dialog.Title>
            <Dialog.Description size="2" mb="3">
              {t("account.2fa_otp_input_prompt")}
            </Dialog.Description>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitOtp();
              }}
            >
              <Flex direction="column" gap="3">
                <TextField.Root
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  value={otpInput}
                  placeholder="123456"
                  onChange={(e) => setOtpInput(e.target.value)}
                />
                <Flex gap="3" justify="end">
                  <Button
                    variant="soft"
                    color="gray"
                    type="button"
                    onClick={() => {
                      window.location.href = "/";
                    }}
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button data-enter-submit type="submit" disabled={!otpInput}>
                    {t("common.confirm")}
                  </Button>
                </Flex>
              </Flex>
            </form>
          </Dialog.Content>
        </Dialog.Root>
        <SudoAuthDialog
          nodeUUID={uuid ?? ""}
          open={showSudoDialog}
          onOpenChange={setShowSudoDialog}
          onVerified={() => setSudoVerified(true)}
        />
      </Theme>

    </TerminalContext.Provider>
  );
};

export default TerminalPage;
