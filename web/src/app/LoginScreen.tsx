import { Notice } from "@/ui/Section";

const ERRORS: Readonly<Record<string, string>> = {
  noAccess: "Dein Konto hat keinen Zugriff auf das Layout Studio.",
  unavailable: "Authentik ist nicht erreichbar. Auf dem Pi erzeugt „ambilight-studio login-link“ einen Einmal-Link.",
  link: "Der Login-Link ist abgelaufen oder wurde schon benutzt.",
  failed: "Die Anmeldung hat nicht geklappt. Versuche es noch einmal.",
};

export function LoginScreen() {
  const reason = new URLSearchParams(globalThis.location.search).get("loginError");
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="flex w-full max-w-[340px] flex-col gap-4 rounded-[4px] border border-edge-strong bg-sheet p-6">
        <h1 className="font-semibold text-[16px] text-white">Ambilight Layout Studio</h1>
        {reason && <Notice>{ERRORS[reason] ?? ERRORS.failed}</Notice>}
        <a
          href="/auth/login"
          className="flex min-h-11 items-center justify-center rounded-[3px] bg-ink font-medium text-ground hover:bg-white"
        >
          Mit Authentik anmelden
        </a>
      </div>
    </main>
  );
}
