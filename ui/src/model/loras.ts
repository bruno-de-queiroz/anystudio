/** What GeneratePanel needs to know about LoRAs, from what the server lists. */
interface Lora {
  name: string;
  role?: string;
  strength: number;
  there: boolean;
}

export function loraPanel(data?: { files: string[]; models: Record<string, Lora[]> }) {
  const byModel = Object.entries(data?.models ?? {});
  const here = new Set(data?.files);
  return {
    /** What each model comes with. */
    usual: Object.fromEntries(byModel.map(([m, list]) => [m, list.map((x) => ({ name: x.name, on: x.there, strength: x.strength }))])),
    info: Object.fromEntries(
      byModel.flatMap(([, list]) => list).map((l) => [l.name, { role: l.role === 'speed' ? ('speed' as const) : undefined, gone: !here.has(l.name) }]),
    ),
    choices: data?.files,
  };
}
