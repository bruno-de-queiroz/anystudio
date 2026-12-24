import { useState } from 'react';
import {
  AssetPicker, AssetTile, AddTile, Badge, Button, CameraPanel, CheckField, ConfirmDialog, Dialog, Fact, Field, GeneratePanel,
  IconButton, Input, LoraList, NumberField, PictureStage, ProgressBar, ReferenceList, SectionHeader, SeedField, Segmented,
  Select, StateSelect, StrengthField, Tabs, TextArea, TextAreaField, Toaster, UploadButton, VersionStrip, toaster,
  type GenerateValues,
} from '../components';
import { Compare, Row, Section } from './Compare';
import * as old from './old';

const none = () => {};
const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#456"/><circle cx="160" cy="80" r="40" fill="#cba"/></svg>')}`;
const models = [
  { id: 'qwen', name: 'Qwen Image 2.1', poses: true },
  { id: 'klein', name: 'Flux 3 Klein' },
];
const states = [{ id: 's1', n: 'At home' }, { id: 's2', n: '1990s' }];
const values: GenerateValues = {
  model: 'qwen', mp: 1, seed: 421337, layout: 'single', lifelike: true, faces: true, control: 1,
  loras: { qwen: [{ name: 'speed.safetensors', on: false, strength: 1 }, { name: 'film_grain.safetensors', on: true, strength: 0.6 }] },
};
const loraInfo = { 'speed.safetensors': { label: 'Speed', role: 'speed' as const }, 'film_grain.safetensors': { own: true, gone: true } };

export function Gallery() {
  const [tab, setTab] = useState('a');
  const [seg, setSeg] = useState('a');
  const [on, setOn] = useState(true);
  const [text, setText] = useState('A tall woman with short hair');
  const [ask, setAsk] = useState(false);
  const [open, setOpen] = useState(false);
  const [strength, setStrength] = useState(1);
  const view = { options: [{ value: 'a', label: 'Qwen Image 2.1' }, { value: 'b', label: 'Flux 3 Klein', disabled: true }], value: 'a', onChange: none };
  return (
    <>
      <Section title="Buttons">
        <Compare old={old.buttons} width={620}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button>Cancel</Button>
            <Button variant="go" icon="spark">Generate picture</Button>
            <Button icon="upload">Upload</Button>
            <Button variant="bare">Close</Button>
            <Button variant="danger">Delete Lamp</Button>
            <Button variant="go" disabled>Run</Button>
            <IconButton icon="dice" label="New seed" />
          </div>
        </Compare>
      </Section>
      <Section title="Fields">
        <Compare old={old.fields}>
          <div style={{ display: 'grid', gap: 13 }}>
            <Field label="Name"><Input defaultValue="Mara" /></Field>
            <Field label="Description"><TextArea value={text} onChange={(e) => setText(e.target.value)} /></Field>
            <Field label="Picture model"><Select aria-label="Picture model" {...view} /></Field>
            <CheckField label="Lifelike" checked={on} onChange={setOn} />
            <CheckField label="Enhance faces" checked={false} onChange={none} />
            <Fact label="Weight, kg" />
            <SeedField value={421337} tip="" onChange={none} onRoll={none} />
          </div>
        </Compare>
        <Row>
          <div style={{ width: 300 }}><TextAreaField label="Script" value={text} onChange={setText} counter maxLength={28} /></div>
          <NumberField label="Height" unit="cm" value={170} onChange={none} inline />
          <Badge>In</Badge>
          <Badge tone="old">File is gone</Badge>
          <StateSelect name="Mara" showName states={states} value="s1" onChange={none} />
          <UploadButton label="Upload" onFiles={none} />
          <UploadButton label="Add view" onFiles={none} look="tile" />
        </Row>
      </Section>
      <Section title="Tiles">
        <Compare old={old.tile}>
          <div style={{ marginBottom: 14 }}>
            <SectionHeader title="Characters" className="tw:mb-2! tw:min-h-30 tw:items-center!">
              <IconButton icon="plus" label="Add to Characters" className="tw:p-6!" />
            </SectionHeader>
            <div data-slot="section" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: '10px 8px', marginTop: 2 }}>
              <AssetTile asset={{ id: 'a', name: 'Mara' }} />
              <AssetTile asset={{ id: 'b', name: 'The long named neighbour' }} on />
              <AddTile label="Add" onClick={none} />
            </div>
          </div>
        </Compare>
        <Row>
          <div style={{ width: 420 }}>
            <ReferenceList
              title="Props" adding onToggleAdd={none} onOpen={none} onRemove={none} onState={none} onHow={none}
              picker={<AssetPicker assets={[{ id: 'w', name: 'Watch' }]} onPick={none} actions={[{ label: 'New prop', onClick: none }]} />}
              items={[{ id: 'l', name: 'Lamp', image: PICTURE, states, stateId: 's1' }]}
            />
          </div>
          <VersionStrip images={[PICTURE, PICTURE]} current={1} onUse={none} onDelete={none} />
        </Row>
      </Section>
      <Section title="Tabs and segments">
        <Compare old={old.tabs}>
          <Tabs label="View" value={tab} onChange={setTab} tabs={[{ id: 'a', label: 'Picture', icon: 'image' }, { id: 'b', label: 'Camera', icon: 'camera' }]} />
          <Tabs look="plain" label="View" value={tab} onChange={setTab} tabs={[{ id: 'a', label: 'Picture', icon: 'image' }, { id: 'b', label: 'Camera', icon: 'camera' }]} />
          <Segmented label="Quality" value={seg} onChange={setSeg} segments={[{ id: 'a', label: 'Draft' }, { id: 'b', label: 'Final' }, { id: 'c', label: 'Both' }]} />
          <Segmented label="Lens" look="lens" value="24" onChange={none} segments={[{ id: '24', label: '24 mm' }, { id: '35', label: '35 mm' }]} />
        </Compare>
        <Compare old={old.sideTabs}>
          <Tabs look="side" label="Role" value={tab} onChange={setTab} tabs={[{ id: 'a', label: 'Frame' }, { id: 'b', label: 'Clip' }, { id: 'c', label: 'Next' }]} />
        </Compare>
        <Segmented look="tools" label="Tool" value="a" onChange={none} segments={[{ id: 'a', label: 'Move' }, { id: 'b', label: 'Wall' }]} />
      </Section>
      <Section title="Generate row">
        <Compare old={old.generate} width={660}>
          <GeneratePanel type="Frame" models={models} size={[1344, 768]} values={values} label="Generate picture" onGenerate={none}
            hint="The current picture is kept as a version" loraInfo={loraInfo} loraChoices={['ink.safetensors', 'paper.safetensors']} />
        </Compare>
        {(['Character', 'Prop', 'Background', 'Clip'] as const).map((type) => (
          <div key={type} data-panel={type} style={{ width: 800, padding: '14px 16px' }}>
            <SectionHeader title={type} />
            <GeneratePanel type={type} models={models} size={[1344, 768]} values={values} onGenerate={none}
              label={type === 'Clip' ? 'Make clip' : 'Generate picture'} busy={type === 'Clip' ? { says: 'Making the clip', progress: 0.4 } : undefined} />
          </div>
        ))}
        <div style={{ width: 460, display: 'grid', gap: 10 }}>
          <StrengthField value={strength} onChange={setStrength} />
          <StrengthField value={1} onChange={none} reason="It cannot follow the figures" />
          <LoraList loras={[{ name: 'speed.safetensors', label: 'Speed', on: false, strength: 1, role: 'speed' }]} choices={['ink.safetensors']}
            onChange={none} onAdd={none} onRemove={none} />
        </div>
      </Section>
      <Section title="Floating panel">
        <Compare old={old.camera} width={660}>
          <div style={{ position: 'relative', height: 330 }}>
            <CameraPanel lens={35} onLens={none} looking={false} onBack={none} onPut={none} onReset={none}
              texture={{ on: true, onChange: none }} controlNet={{ on: false, onChange: none }} onRegeneratePlace={none} />
          </div>
        </Compare>
      </Section>
      <Section title="Picture">
        <Row>
          <div style={{ width: 360 }}>
            <PictureStage image={PICTURE} note="No picture yet. This is the camera view." corner={<IconButton icon="undo" label="Undo" look="over" />}
              flyout={{ icon: 'layers', label: 'Who is in the view', open, onToggle: () => setOpen(!open), content: <Button small>Mara</Button> }} />
          </div>
          <div style={{ width: 360 }}>
            <PictureStage image={PICTURE} busy={<ProgressBar says="Painting the picture" progress={0.6} />} />
          </div>
          <div style={{ width: 360 }}>
            <PictureStage busy={<ProgressBar says="Waiting" progress={0} />} />
          </div>
        </Row>
      </Section>
      <Section title="Dialog">
        <Row>
          <Button data-open="old" onClick={() => {
            const d = document.body.appendChild(document.createElement('dialog'));
            d.innerHTML = old.dialog;
            d.onclick = () => d.remove();
            d.showModal();
          }}>Old dialog</Button>
          <Button data-open="new" onClick={() => setAsk(true)}>New dialog</Button>
          <Button data-open="toast" onClick={() => toaster('Lamp deleted', { duration: Infinity, action: { label: 'Undo', onAction: none } })}>Message</Button>
          <Dialog open={false} onClose={none}>-</Dialog>
        </Row>
        <ConfirmDialog open={ask} title="Delete Lamp?" action="Delete Lamp" danger onConfirm={() => setAsk(false)} onCancel={() => setAsk(false)}>
          <p>It is used in 3 frames.</p>
        </ConfirmDialog>
      </Section>
      <Toaster />
    </>
  );
}
