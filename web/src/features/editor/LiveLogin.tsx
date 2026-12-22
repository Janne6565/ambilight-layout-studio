import { useState } from "react";
import { LoginForm } from "@/features/device/LoginForm";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import type { Editor } from "./useEditorLogic";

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
      {open && (
        <Dialog title="Bei HyperHDR anmelden" onClose={() => setOpen(false)}>
          <LoginForm onDone={done} />
        </Dialog>
      )}
    </>
  );
}
