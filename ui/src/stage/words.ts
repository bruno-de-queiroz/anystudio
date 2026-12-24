/* The few words the stage itself sends to a model, and the reading of the answers */
import { inOrder, onFloor, type Resources, type Spot, type StageScene } from '../lib/stage';
import { jointsOf, lensOf, placeFigure } from '../lib/poses';

/* the same as kindOf in lib/prompts/shared, which is not in this branch yet */
export function kindOf(a: { look?: string; wear?: string }, height: number): string {
  const t = `${a.look || ''} ${a.wear || ''}`.toLowerCase();
  const at = (r: RegExp) => r.exec(t)?.index ?? 1e9;
  const w = at(/\b(woman|girl|female|she|her|lady|mother|mom|mum|wife|daughter|sister|grandma|grandmother)\b/);
  const m = at(/\b(man|boy|male|he|his|guy|father|dad|husband|son|brother|grandpa|grandfather)\b/);
  const small = height < 1.35;
  if (w === m) return small ? 'a small child' : 'an adult';
  if (w < m) return small ? 'a small girl' : 'a woman';
  return small ? 'a small boy' : 'a man';
}

export const dot = (s: string) => (!s || /[.!?]$/.test(s) ? s : s + '.');

/** The list in an answer, also with words around it. */
export function listIn(answer: string): { name?: unknown; box?: unknown; pose?: unknown }[] {
  try {
    const list: unknown = JSON.parse(answer.slice(answer.indexOf('['), answer.lastIndexOf(']') + 1));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** What is around each person, by their number. The model now and then forgets the brackets around the list. */
export function spotWords(answer: string, people: Spot[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of answer.matchAll(/\{[^{}]*\}/g)) {
    let entry: { n?: number; where?: unknown };
    try {
      entry = JSON.parse(m[0]);
    } catch {
      continue;
    }
    const person = people[(entry.n ?? 0) - 1];
    const words = String(entry.where || '').replace(/[<>"\n]/g, ' ').trim().replace(/\.$/, '').slice(0, 200);
    if (person && words) out[person.a.name] = words[0]!.toLowerCase() + words.slice(1);
  }
  return out;
}

/* measured words say something: somebody is near somebody, or a part of the picture is empty */
function measured(scene: StageScene, people: Spot[], W: number, H: number): boolean {
  const lens = lensOf(scene.camera, W, H);
  const close = people.some((q, i) => people.slice(0, i).some((o) => Math.hypot(o.p.x - q.p.x, o.p.z - q.p.z) < 3));
  const x = people.flatMap((q) =>
    jointsOf(q.p)
      .map((j) => lens.toScreen(placeFigure(q.p)(j)))
      .filter((c) => c[2] > 0.15)
      .map((c) => c[0] / W),
  );
  return close || Math.max(1 - Math.max(...x), Math.min(...x)) > 0.33;
}

/** Then the floor alone says enough about where everybody is, and the vision model is not asked. */
export function plain(scene: StageScene, res: Resources, people: Spot[], W: number, H: number): boolean {
  return measured(scene, inOrder(people), W, H) && people.every((q) => onFloor(scene, res, q.p, W, H));
}

/** The picture of the place with a numbered mark on everybody, from left to right. */
export function markPeople(g: CanvasRenderingContext2D, scene: StageScene, people: Spot[], W: number, H: number) {
  const lens = lensOf(scene.camera, W, H);
  g.strokeStyle = g.fillStyle = '#f00';
  g.lineWidth = 6;
  g.font = 'bold 44px Arial';
  g.textAlign = 'center';
  people.forEach((q, i) => {
    const J = jointsOf(q.p).map((j) => lens.toScreen(placeFigure(q.p)(j)));
    const x = Math.max(20, Math.min(W - 20, (J[10]![0] + J[13]![0]) / 2));
    const y = Math.min(H - 14, Math.max(J[10]![1], J[13]![1]));
    const top = Math.max(50, J[1]![1]);
    g.beginPath();
    g.moveTo(x, top);
    g.lineTo(x, y);
    g.stroke();
    g.beginPath();
    g.arc(x, y, 13, 0, 7);
    g.fill();
    g.save();
    g.strokeStyle = '#fff';
    g.strokeText(String(i + 1), x, top - 8);
    g.restore();
    g.fillText(String(i + 1), x, top - 8);
  });
}
