/* The old app/stage.js with what it needs from the old app, as classic scripts in the global scope */
import posesSrc from '../../app/poses.js?raw';
import stageSrc from '../../app/stage.js?raw';
import appSrc from '../../app/app.js?raw';
import engineSrc from '../../app/engine.js?raw';
import { SHEETS, encodeShape, paintSheet, roomPixels, sampleShape } from './sample-stage.mjs';

export type Any = any; // the old scripts have no types

/* the files of the made-up film, as data URLs */
function fileOf(width: number, height: number, paint: (g: CanvasRenderingContext2D) => void): string {
  const v = document.createElement('canvas');
  v.width = width;
  v.height = height;
  paint(v.getContext('2d')!);
  return v.toDataURL();
}
const pixels = (p: { width: number; height: number; data: Uint8ClampedArray }) =>
  fileOf(p.width, p.height, (g) => g.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0));
export const FILES: Record<string, string> = {
  'room.png': pixels(roomPixels()),
  'shape.png': pixels(encodeShape(sampleShape())),
  ...Object.fromEntries(Object.entries(SHEETS).map(([name, pieces]) => [name, fileOf(1200, 800, (g) => paintSheet(g, pieces))])),
};

/* ---- the old code, as classic scripts in the global scope ---- */
const lines = appSrc.split('\n');
const lineWith = (start: string) => lines.findIndex((l) => l.startsWith(start));
const appPart = (from: string, to = from) => lines.slice(lineWith(from), lineWith(to) + 1).join('\n');
const down = lineWith("document.addEventListener('pointerdown',e=>{const t=e.target;if(t.closest?.('#pic')");
const old = [
  'var U={id:1,tab:"cam",net:false,busy:""},C=null,pk={lv:"frame",id:1},open=true,dlg={open:false},jobs=[],film={format:"16:9"},frames=[],assets=[],LENS=[];',
  'var $=s=>document.querySelector(s),esc=String,ic=()=>"",ib=()=>"",toast=()=>{},gone=null,fail=console.error,isOld=()=>false,save=()=>{},touch=()=>{},ast=n=>n=="@me"?C?.eye?.me:assets.find(a=>a.n==n),refs=()=>assets.slice(1),cur=()=>frames[0],fi=()=>frames[0],draw=()=>rooms(),src=n=>window.FILES[n],setOf=()=>window.SET?{d3:true}:null,blockedSet=f=>!!window.SET,figsOf=()=>null,figList=()=>null,drawOn=()=>{},shH=0,shMax=false,size=()=>{},charPage=()=>rooms();',
  lines[1]!.match(/const cam=.*?\}\);/)![0],
  appSrc.match(/const FMT=\{.*?\};/)![0],
  appPart('const AR='),
  engineSrc.split('\n').find((l) => l.startsWith('const hash='))!,
  posesSrc,
  appPart('const FIGC=', 'const rooms='),
  appPart('function camDone('),
  appPart('function drag('),
  lines.slice(down, lines.indexOf('});', down) + 1).join('\n'),
  stageSrc,
].join('\n;\n');
(window as Any).FILES = FILES;
const script = document.createElement('script');
script.textContent = old;
document.body.append(script);
// oxlint-disable-next-line no-eval -- the old scripts only run as page code
export const run = (code: string): Any => (0, eval)(code);
