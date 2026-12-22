import type { ReactNode } from "react";
import { ApiError } from "@/app/api";
import { leds, plural } from "@/domain/format";
import { summarizeOutputs } from "@/domain/wled";
import { Button } from "@/ui/Button";
import { Popover } from "@/ui/Popover";
import { type DotState, StatusDot } from "@/ui/Section";
import type { Device } from "./useDevice";
import type { Wled } from "./useWled";

function deviceText({ status, running, runningLayout }: Device): string {
  if (status.isPending) return "Verbindung wird geprüft …";
  if (status.error) return status.error.message;
  if (!running) return "HyperHDR hat noch kein Layout.";
  const name = runningLayout ? `„${runningLayout.name}“` : "ein Layout, das so nicht im Studio gespeichert ist,";
  return `Es läuft ${name} mit ${leds(running.length)}.`;
}

const deviceState = ({ status }: Device): DotState => (status.isPending ? "unknown" : status.error ? "error" : "ok");

function wledText({ status, current, differing }: Wled): string {
  if (status.isPending) return "Verbindung wird geprüft …";
  if (status.error) return status.error.message;
  if (!current) return "WLED hat noch keine Ausgänge gemeldet.";
  const text = `${summarizeOutputs(current.outputs)}.`;
  if (differing === 0) return `${text} Das passt zum Aufbau.`;
  return `${text} ${plural(differing, "Ausgang weicht", "Ausgänge weichen")} vom Aufbau ab.`;
}

function wledState({ status, current, differing }: Wled): DotState {
  const unset = status.error instanceof ApiError && status.error.code === "notConfigured";
  if (status.isPending || unset) return "unknown";
  if (status.error || !current) return "error";
  return differing > 0 || !current.supported ? "warning" : "ok";
}

interface DeviceCardProps {
  readonly name: string;
  readonly state: DotState;
  readonly text: string;
  readonly className?: string;
  readonly children: ReactNode;
}

const DeviceCard = ({ name, state, text, className = "bg-line", children }: DeviceCardProps) => (
  <section className={`flex flex-col gap-2.5 rounded-[20px] p-3.5 ${className}`}>
    <div className="flex items-center gap-2">
      <StatusDot state={state} />
      <h2 className="font-bold text-[16px]">{name}</h2>
    </div>
    <p className="text-pretty text-soft">{text}</p>
    <div className="flex gap-1.5">{children}</div>
  </section>
);

interface WledCardProps {
  readonly wled: Wled;
  readonly className?: string;
  readonly buttonClass?: string;
  readonly onOpen?: () => void;
}

/** Says what WLED is set to. */
export function WledCard({ wled, className, buttonClass = "bg-high", onOpen }: WledCardProps) {
  const open = () => {
    onOpen?.();
    wled.show();
  };
  return (
    <DeviceCard name="WLED" state={wledState(wled)} text={wledText(wled)} className={className}>
      <Button className={`flex-1 ${buttonClass}`} onClick={open}>
        WLED-Abgleich
      </Button>
    </DeviceCard>
  );
}

interface DevicesMenuProps {
  readonly device: Device;
  readonly wled: Wled;
  readonly onBackups: () => void;
}

/** Shows at a glance whether both devices answer. The menu says what they run. */
export function DevicesMenu({ device, wled, onBackups }: DevicesMenuProps) {
  const button = (
    <>
      <span className="flex items-center gap-[7px]">
        <StatusDot state={deviceState(device)} />
        HyperHDR
      </span>
      <span className="flex items-center gap-[7px]">
        <StatusDot state={wledState(wled)} />
        WLED
      </span>
    </>
  );
  const recheck = () => {
    void device.status.refetch();
    void wled.status.refetch();
  };
  return (
    <Popover
      label="Geräte"
      buttonLabel={`HyperHDR: ${deviceText(device)} WLED: ${wledText(wled)}`}
      button={button}
      buttonClass="flex min-h-11 items-center gap-3.5 rounded-full px-3.5 font-medium text-[13px] text-soft"
      className="rounded-[26px] p-2"
    >
      {(close) => (
        <>
          <DeviceCard name="HyperHDR" state={deviceState(device)} text={deviceText(device)}>
            <Button
              className="flex-1 bg-high px-2"
              onClick={() => {
                close();
                onBackups();
              }}
            >
              Sicherungen
            </Button>
            <Button
              className="flex-1 bg-high px-2"
              loading={device.status.isFetching || wled.status.isFetching}
              onClick={recheck}
            >
              Neu prüfen
            </Button>
          </DeviceCard>
          <WledCard wled={wled} onOpen={close} />
        </>
      )}
    </Popover>
  );
}
