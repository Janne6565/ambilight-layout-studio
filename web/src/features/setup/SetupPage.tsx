import { useState } from "react";
import { HistoryButtons, SavedText, Shell, Workbench } from "@/app/Shell";
import { WledDialog } from "@/features/device/WledDialog";
import { Button } from "@/ui/Button";
import { CheckList } from "@/ui/CheckList";
import { Panel } from "@/ui/Section";
import { Segmented } from "@/ui/Segmented";
import { Toggles } from "@/ui/Toggles";
import { ReviewDialog } from "./ReviewDialog";
import { SegmentDetails } from "./SegmentDetails";
import { SegmentsPanel } from "./SegmentsPanel";
import { SetupCanvas } from "./SetupCanvas";
import { SetupMenu } from "./SetupMenu";
import { SignalPath } from "./SignalPath";
import { type SetupEditor, useSetupLogic } from "./useSetupLogic";
import { WiringPanel } from "./WiringPanel";

const TABS = [
  { value: "segments", text: "Segmente" },
  { value: "wiring", text: "Verkabelung" },
] as const;

function ViewToggles({ view }: { readonly view: SetupEditor["view"] }) {
  const items = [
    { text: "Einrasten", on: view.snap, flip: () => view.setSnap(!view.snap) },
    { text: "Maße", on: view.dimensions, flip: () => view.setDimensions(!view.dimensions) },
    { text: "Datenfluss", on: view.flow, flip: () => view.setFlow(!view.flow) },
    { text: "Nummern", on: view.numbers, flip: () => view.setNumbers(!view.numbers) },
  ];
  return (
    <div className="relative z-3 flex justify-center">
      <Toggles items={items} />
    </div>
  );
}

function Checks({ editor }: { readonly editor: SetupEditor }) {
  const items = editor.checks.map(({ level, text, action }) => ({
    level,
    text,
    action: action && (
      <Button size="small" onClick={() => editor.showTab(action.tab, action.segmentId)}>
        {action.label}
      </Button>
    ),
  }));
  return (
    <Panel className="py-4">
      <CheckList items={items} />
    </Panel>
  );
}

export function SetupPage() {
  const editor = useSetupLogic();
  const [reviewing, setReviewing] = useState(false);
  const { draft, setupDraft, setup, setupDirty, tab, showTab } = editor;
  const actions = (
    <>
      <HistoryButtons history={setupDraft} />
      {setupDirty ? <Button onClick={() => setupDraft.commit(setup)}>Verwerfen</Button> : <SavedText />}
      <Button variant="primary" disabled={!setupDirty || !draft.name.trim()} onClick={() => setReviewing(true)}>
        Umbau prüfen
      </Button>
    </>
  );
  return (
    <Shell lead={<SetupMenu editor={editor} />} actions={actions}>
      <Workbench
        leftLabel="Aufbau"
        left={
          <>
            <Segmented label="Bereich" options={TABS} value={tab} onChange={(next) => showTab(next)} />
            {tab === "segments" ? <SegmentsPanel editor={editor} /> : <WiringPanel editor={editor} />}
          </>
        }
        rightLabel="Segment"
        right={
          <>
            <SegmentDetails editor={editor} />
            <Checks editor={editor} />
          </>
        }
      >
        <ViewToggles view={editor.view} />
        <SetupCanvas editor={editor} />
      </Workbench>
      <SignalPath editor={editor} />
      {reviewing && <ReviewDialog editor={editor} onClose={() => setReviewing(false)} />}
      {editor.wled.open && <WledDialog wled={editor.wled} />}
    </Shell>
  );
}
