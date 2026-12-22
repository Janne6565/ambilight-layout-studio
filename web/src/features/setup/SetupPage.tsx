import { useState } from "react";
import { Shell } from "@/app/Shell";
import { formatNumber } from "@/domain/format";
import { presentCount, totalLeds } from "@/domain/setup";
import { WledDialog } from "@/features/device/WledDialog";
import { RunBar } from "@/features/shared/RunBar";
import { Button } from "@/ui/Button";
import { CheckList } from "@/ui/CheckList";
import { Section } from "@/ui/Section";
import { Segmented } from "@/ui/Segmented";
import { Table } from "@/ui/Table";
import { ReviewDialog } from "./ReviewDialog";
import { SegmentDetails } from "./SegmentDetails";
import { SegmentsPanel } from "./SegmentsPanel";
import { SetupCanvas } from "./SetupCanvas";
import { StartDialog } from "./StartDialog";
import { type SetupEditor, useSetupLogic } from "./useSetupLogic";
import { WiringPanel } from "./WiringPanel";

const TABS = [
  { value: "segments", text: "Segmente" },
  { value: "wiring", text: "Verkabelung" },
] as const;

function SetupToolbar({ view }: { readonly view: SetupEditor["view"] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-line border-b px-4 py-2.5">
      <Button pressed={view.snap} onClick={() => view.setSnap(!view.snap)}>
        Einrasten
      </Button>
      <Button pressed={view.dimensions} onClick={() => view.setDimensions(!view.dimensions)}>
        Maße
      </Button>
      <Button pressed={view.flow} onClick={() => view.setFlow(!view.flow)}>
        Datenfluss
      </Button>
      <Button pressed={view.numbers} onClick={() => view.setNumbers(!view.numbers)}>
        LED-Nummern
      </Button>
      <span className="ml-auto text-[12px] text-muted">Quadrat: Start-LED. Ring: dauerhaft aus. Kreuz: fehlt.</span>
    </div>
  );
}

function RightPanel({ editor }: { readonly editor: SetupEditor }) {
  const { draft, checks, tab, showTab } = editor;
  const items = checks.map(({ level, text, action }) => ({
    level,
    text,
    action: action && <Button onClick={() => showTab(action.tab, action.segmentId)}>{action.label}</Button>,
  }));
  return (
    <>
      {tab === "segments" && <SegmentDetails editor={editor} />}
      <Section title="Prüfung">
        <CheckList items={items} />
      </Section>
      <Section title="Statistik">
        <div className="flex items-baseline justify-between">
          <span className="text-muted">LEDs gesamt</span>
          <span className="num font-medium text-[22px] text-white">{totalLeds(draft)}</span>
        </div>
        <Table
          head={["Segment", "LEDs", "Länge", "LEDs/m"]}
          rows={draft.segments.map((segment) => ({
            key: segment.id,
            cells: [
              segment.name,
              presentCount(segment),
              `${formatNumber(segment.length / 100, 2)} m`,
              formatNumber(segment.density),
            ],
          }))}
        />
      </Section>
    </>
  );
}

export function SetupPage() {
  const editor = useSetupLogic();
  const [dialog, setDialog] = useState<"start" | "review" | null>(null);
  const { draft, setupDraft, setup, setupDirty, tab, showTab, runs, pick } = editor;
  const close = () => setDialog(null);
  const left = (
    <>
      <div className="flex flex-col gap-2 border-line border-b px-4 py-3">
        <Segmented label="Bereich" options={TABS} value={tab} onChange={(next) => showTab(next)} />
        <Button onClick={() => setDialog("start")}>Umbau beginnen oder Aufbau wechseln</Button>
      </div>
      {tab === "segments" ? (
        <SegmentsPanel editor={editor} onStart={() => setDialog("start")} />
      ) : (
        <WiringPanel editor={editor} />
      )}
    </>
  );
  const actions = (
    <>
      <Button disabled={!setupDirty} onClick={() => setupDraft.commit(setup)}>
        Verwerfen
      </Button>
      <Button variant="primary" disabled={!setupDirty || !draft.name.trim()} onClick={() => setDialog("review")}>
        Umbau prüfen
      </Button>
    </>
  );
  return (
    <Shell
      name={draft.name}
      nameLabel="Name des Aufbaus"
      onRename={(name) => setupDraft.commit({ ...draft, name }, "name")}
      status={<span className="whitespace-nowrap">{setupDirty ? "Nicht übernommen" : "Gespeichert"}</span>}
      history={setupDraft}
      actions={actions}
      left={left}
      right={<RightPanel editor={editor} />}
    >
      <SetupToolbar view={editor.view} />
      <SetupCanvas editor={editor} />
      <div className="border-line border-t bg-panel px-4 pt-2.5 pb-3">
        <RunBar runs={runs} onPick={(run) => pick(run.key)} />
      </div>
      {dialog === "start" && <StartDialog editor={editor} onClose={close} />}
      {dialog === "review" && <ReviewDialog editor={editor} onClose={close} />}
      {editor.wled.open && <WledDialog wled={editor.wled} />}
    </Shell>
  );
}
