import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { loginToHyperHdr } from "@/app/api";
import { Button } from "@/ui/Button";
import { Label, TextField } from "@/ui/Field";
import { Hint, Notice } from "@/ui/Section";
import { STATUS_KEY } from "./useDevice";

/** Exchanges the HyperHDR password for a token on the Pi. */
export function LoginForm({ onDone }: { readonly onDone?: () => void }) {
  const client = useQueryClient();
  const [password, setPassword] = useState("");
  const login = useMutation({
    mutationFn: loginToHyperHdr,
    retry: false,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: STATUS_KEY });
      onDone?.();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    login.mutate(password);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5 rounded-[22px] bg-tile p-4">
      <div className="flex flex-wrap items-end gap-2">
        <Label text="HyperHDR-Passwort" className="flex-[1_1_200px]">
          <TextField type="password" autoComplete="off" value={password} onChange={setPassword} />
        </Label>
        <Button type="submit" variant="light" disabled={!password} loading={login.isPending}>
          Anmelden
        </Button>
      </div>
      {login.error && <Notice>{login.error.message}</Notice>}
      <Hint>
        Der Dienst auf dem Pi speichert nur das Zugangstoken. Nach mehreren falschen Versuchen sperrt HyperHDR die
        Anmeldung.
      </Hint>
    </form>
  );
}
