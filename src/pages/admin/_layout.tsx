import { Outlet } from "react-router-dom";

import AdminPanelBar from "../../components/admin/AdminPanelBar";
import { updateSettingsWithToast, useSettings } from "@/lib/api";
import { Button, Dialog, Theme } from "@radix-ui/themes";
import { useState } from "react";
import { Eula } from "@/utils/field";
import { useAccount } from "@/contexts/AccountContext";
import { normalizeLanguage, readStoredLanguage } from "@/utils/language";

// Mount only after authentication so settings are fetched with a valid session.
const EulaDialog = () => {
  const { settings, loading, error } = useSettings();
  const lang = readStoredLanguage() || "en";
  const [accepted, setAccepted] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const open =
    !loading && !error && !accepted && settings.eula_accepted === false &&
    normalizeLanguage(lang).startsWith("zh");

  const accept = async () => {
    if (accepting) return;
    setAccepting(true);
    try {
      await updateSettingsWithToast({ eula_accepted: true }, (key) => key);
      setAccepted(true);
    } catch {
      // The toast reports the error; keep the dialog open so acceptance can retry.
    } finally {
      setAccepting(false);
    }
  };

  return (
    <Dialog.Root open={open}>
      <Dialog.Content>
        <Dialog.Title>法律声明与合规指引</Dialog.Title>
        <div className="flex flex-col gap-2">
          <div className="max-h-[70vh] overflow-y-auto space-y-4">
            <pre className="text-wrap">{Eula}</pre>
          </div>
          <div className="flex flex-row gap-2 justify-end items-center">
            <Button
              variant="soft"
              color="red"
              onClick={() => window.close()}
            >
              不接受
            </Button>
            <Button
              variant="solid"
              disabled={accepting}
              loading={accepting}
              onClick={() => void accept()}
            >
              我已详细阅读并接受
            </Button>
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
};

const AdminLayout = () => {
  const { account, loading } = useAccount();
  return (
    <div className="relative z-10">
      {!loading && account?.logged_in && <EulaDialog />}
      <Theme style={{ backgroundColor: "transparent" }}>
        <AdminPanelBar content={<Outlet />} />
      </Theme>
    </div>
  );
};

export default AdminLayout;
