import { useMemo, useState } from "react";
import { importAsNewSetup, importIntoSetup, matchesSetup } from "@/domain/detect";
import { parseLayout } from "@/domain/exchange";
import { formatNumber, leds, uniqueName } from "@/domain/format";
import { directionText } from "@/domain/geometry";
import { totalLeds } from "@/domain/setup";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Label, TextField, textAreaClass } from "@/ui/Field";
import { FileButton } from "@/ui/FileButton";
import { Hint, Notice } from "@/ui/Section";
import type { Editor } from "./useEditorLogic";

interface ImportDialogProps {
  readonly editor: Editor;
  readonly onClose: () => void;
}

const PLACEHOLDER = '[{ "hmin": 0.88, "hmax": 0.9, "vmin": 0.92, "vmax": 1, "group": 0 }, …]';

function useImportLogic({ editor, onClose }: ImportDialogProps) {
  const { setup, workspace, toast } = editor;
  const [text, setText] = useState("");
  const [name, setName] = useState("Import");
  const parsed = useMemo(() => (text.trim() ? parseLayout(text) : null), [text]);
  const zones = parsed?.ok ? parsed.zones : null;
  const fits = useMemo(() => zones !== null && matchesSetup(setup, zones), [setup, zones]);
  const detected = useMemo(() => (zones ? importAsNewSetup(setup, zones, "Import") : null), [setup, zones]);
  const sameCount = zones?.length === totalLeds(setup);

  const loadFile = async (file: File) => {
    setText(await file.text());
    setName(file.name.replace(/\.[^.]+$/, ""));
  };
  const loadFromDevice = async () => {
    const { data, error } = await editor.device.status.refetch();
    if (error || !data) return toast(error?.message ?? "HyperHDR ist nicht erreichbar.");
    setText(JSON.stringify(data.leds, null, 1));
    setName("Aus HyperHDR");
  };
  const importHere = async () => {
    const layout = zones && importIntoSetup(setup, zones, name.trim());
    if (!layout) return;
    await editor.add(layout, "Layout importiert.");
    onClose();
  };
  const importWithSetup = async () => {
    if (!zones) return;
    if (editor.layoutDirty || editor.setupDirty) {
      return toast("Speichere oder verwirf zuerst deine offenen Änderungen, denn der Aufbau wechselt.");
    }
    const names = workspace.setups.map((item) => item.name);
    const created = importAsNewSetup(setup, zones, name.trim());
    const next = {
      ...workspace,
      currentSetupId: created.setup.id,
      setups: [...workspace.setups, { ...created.setup, name: uniqueName(created.setup.name, names) }],
      layouts: [...workspace.layouts, created.layout],
    };
    if (await editor.replace(next, "Layout mit eigenem Aufbau importiert.", created.layout.id)) onClose();
  };
  return {
    text,
    setText,
    name,
    setName,
    parsed,
    detected,
    fits,
    sameCount,
    loadFile,
    loadFromDevice,
    importHere,
    importWithSetup,
    count: zones?.length ?? 0,
  };
}

export function ImportDialog(props: ImportDialogProps) {
  const { editor, onClose } = props;
  const logic = useImportLogic(props);
  const { parsed, detected, fits, sameCount } = logic;
  const blocked = !parsed?.ok || !logic.name.trim() || editor.saving;
  return (
    <Dialog title="Layout importieren" onClose={onClose}>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="light"
          className="flex-[1_1_180px]"
          loading={editor.device.status.isFetching}
          onClick={() => void logic.loadFromDevice()}
        >
          Aus HyperHDR laden
        </Button>
        <FileButton
          accept=".json,.txt,application/json"
          className="flex-[1_1_180px]"
          onPick={(file) => void logic.loadFile(file)}
        >
          Datei wählen
        </FileButton>
      </div>
      <Label text="Oder JSON aus HyperHDR einfügen">
        <textarea
          value={logic.text}
          onChange={(event) => logic.setText(event.target.value)}
          placeholder={PLACEHOLDER}
          spellCheck={false}
          rows={6}
          className={textAreaClass}
        />
      </Label>
      {parsed && !parsed.ok && <Notice>{parsed.error}</Notice>}
      {parsed?.ok && detected && (
        <div className="flex flex-col gap-0.5 rounded-[20px] bg-tile px-4.5 py-3.5 text-[13px] text-dim">
          <strong className="font-semibold text-[14px] text-ink">
            {leds(logic.count)} erkannt{fits && ", passt zum Aufbau"}
          </strong>
          {detected.setup.segments.map((segment) => (
            <div key={segment.id}>
              {segment.name}: {leds(segment.count)}, {directionText(segment.side, segment.reversed)}, etwa{" "}
              {formatNumber(segment.length, 0)} cm
            </div>
          ))}
          {parsed.notes.map((note) => (
            <div key={note}>{note}</div>
          ))}
        </div>
      )}
      {parsed?.ok && !fits && (
        <Notice>
          {sameCount
            ? "Die Seiten oder Laufrichtungen passen nicht zum aktuellen Aufbau. Mit einem eigenen Aufbau stimmt die Darstellung."
            : `Der aktuelle Aufbau hat ${leds(totalLeds(editor.setup))}. Das Layout braucht deshalb einen eigenen Aufbau.`}
        </Notice>
      )}
      <Label text="Name">
        <TextField value={logic.name} onChange={logic.setName} />
      </Label>
      <div className="flex flex-wrap gap-2">
        <Button
          size="large"
          className="flex-[1_1_220px]"
          variant={!parsed?.ok || fits ? "primary" : "raised"}
          disabled={blocked || !sameCount}
          onClick={() => void logic.importHere()}
        >
          In diesen Aufbau importieren
        </Button>
        <Button
          size="large"
          className="flex-[1_1_220px]"
          variant={parsed?.ok && !fits ? "primary" : "raised"}
          disabled={blocked}
          onClick={() => void logic.importWithSetup()}
        >
          Mit eigenem Aufbau importieren
        </Button>
      </div>
      <Hint>Die Zahlen werden unverändert übernommen, bis du ein Segment in der Abtastung änderst.</Hint>
    </Dialog>
  );
}
