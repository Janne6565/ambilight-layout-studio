import { Copy } from "lucide-react";
import { useStudio } from "@/app/StudioProvider";
import { useCopy } from "@/app/useCopy";
import { homeAssistantConfig, homeAssistantOrigin, newWebhookToken } from "@/domain/webhooks";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { inputClass, Label, Switch, textAreaClass } from "@/ui/Field";
import { Hint } from "@/ui/Section";

function useWebhooksLogic() {
  const { workspace, layouts, save, saving } = useStudio();
  const { webhooks } = workspace;
  const { origin } = globalThis.location;
  const internal = homeAssistantOrigin(origin);
  const rows = layouts.map(({ id, name }) => {
    const token = webhooks[id];
    return { id, name: name || "Ohne Namen", url: token ? `${origin}/hook/${token}` : null };
  });
  const toggle = (id: string, on: boolean) => {
    const { [id]: _, ...rest } = webhooks;
    const next = on ? { ...rest, [id]: newWebhookToken() } : rest;
    void save({ ...workspace, webhooks: next }, on ? "Webhook angelegt." : "Webhook gelöscht.");
  };
  const active = rows.flatMap(({ name, url }) => (url ? [{ name, url: url.replace(origin, internal) }] : []));
  return {
    rows,
    toggle,
    saving,
    config: active.length > 0 ? homeAssistantConfig(active) : null,
    isLocal: internal !== origin,
  };
}

/** Secret addresses with which home automation can switch layouts. */
export function WebhooksDialog({ onClose }: { readonly onClose: () => void }) {
  const { rows, toggle, saving, config, isLocal } = useWebhooksLogic();
  const copy = useCopy();
  return (
    <Dialog title="Webhooks" onClose={onClose}>
      <p className="text-pretty text-soft">
        Ein POST an die Adresse setzt das Layout auf HyperHDR aktiv, so wie es zuletzt gespeichert wurde. Läuft es
        schon, passiert nichts.
      </p>
      <ul className="flex flex-col gap-1.5">
        {rows.map(({ id, name, url }) => (
          <li key={id} className="flex flex-col gap-1.5 rounded-[22px] bg-tile px-4.5 py-2.5">
            <Switch label={name} checked={url !== null} disabled={saving} onChange={(on) => toggle(id, on)} />
            {url && (
              <div className="flex gap-1.5 pb-1.5">
                <input
                  readOnly
                  aria-label={`Adresse für ${name}`}
                  value={url}
                  onFocus={(event) => event.target.select()}
                  className={inputClass}
                />
                <Button
                  icon
                  variant="raised"
                  aria-label={`Adresse für ${name} kopieren`}
                  title="Adresse kopieren"
                  onClick={() => void copy(url, "Adresse kopiert.")}
                >
                  <Copy aria-hidden size={18} />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <Hint>
        Wer die Adresse kennt, kann das Layout umschalten. Aus- und wieder einschalten erzeugt eine neue Adresse, die
        alte gilt dann nicht mehr.
      </Hint>
      {config && (
        <>
          <Label text="Für die configuration.yaml von Home Assistant">
            <textarea readOnly value={config} spellCheck={false} rows={9} className={textAreaClass} />
          </Label>
          {isLocal && (
            <Hint>
              Gilt, wenn Home Assistant auf demselben Pi läuft. Auf einem anderen Gerät ersetzt du 127.0.0.1 durch die
              IP-Adresse des Pi.
            </Hint>
          )}
          <Button variant="primary" size="large" onClick={() => void copy(config, "Konfiguration kopiert.")}>
            Konfiguration kopieren
          </Button>
        </>
      )}
    </Dialog>
  );
}
