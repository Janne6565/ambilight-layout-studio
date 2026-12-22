import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { loginToHyperHdr } from "@/app/api";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Label, TextField } from "@/ui/Field";
import { Hint, Notice } from "@/ui/Section";
import type { Editor } from "./useEditorLogic";

interface LoginDialogProps {
  readonly onDone: () => void;
  readonly onClose: () => void;
}

function LoginDialog({ onDone, onClose }: LoginDialogProps) {
  const [password, setPassword] = useState("");
  const login = useMutation({ mutationFn: loginToHyperHdr, retry: false, onSuccess: onDone });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    login.mutate(password);
  };
  return (
    <Dialog title="Bei HyperHDR anmelden" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Label text="HyperHDR-Passwort">
          <TextField type="password" autoComplete="off" value={password} onChange={setPassword} />
        </Label>
        {login.error && <Notice>{login.error.message}</Notice>}
        <Hint>
          Das Passwort, mit dem du dich in der HyperHDR-Oberfläche anmeldest. Der Dienst auf dem Pi speichert nur das
          Zugangstoken, das er dafür bekommt. Nach mehreren falschen Versuchen sperrt HyperHDR die Anmeldung.
        </Hint>
        <Button type="submit" variant="primary" disabled={!password} loading={login.isPending}>
          Anmelden
        </Button>
      </form>
    </Dialog>
  );
}

/** Says why there is no live picture, and offers the login if that is the reason. */
export function LiveStatus({ editor }: { readonly editor: Editor }) {
  const { live, source } = editor.picture;
  const [open, setOpen] = useState(false);
  if (source !== "live") return null;
  const done = () => {
    setOpen(false);
    live.retry();
  };
  return (
    <>
      {live.problem && (
        <div role="status" className="flex flex-wrap items-center gap-3 border-line border-b bg-sheet px-4 py-2">
          <span className="min-w-0 flex-1">{live.problem.text}</span>
          {live.problem.needsLogin && (
            <Button variant="primary" onClick={() => setOpen(true)}>
              Anmelden
            </Button>
          )}
        </div>
      )}
      {open && <LoginDialog onDone={done} onClose={() => setOpen(false)} />}
    </>
  );
}
