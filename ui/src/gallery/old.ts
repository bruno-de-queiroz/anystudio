/* The markup of app/app.js, as it stands today. */
import { ICONS, type IconName } from '../components';

export const ic = (n: IconName) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;

export const buttons = `<div class="row"><button>Cancel</button><button class="go it">${ic('spark')}Generate picture</button><button class="it">${ic('upload')}Upload</button><button class="bare">Close</button><button class="danger">Delete Lamp</button><button class="go" disabled>Run</button><button class="ib" aria-label="New seed">${ic('dice')}</button></div>`;

export const fields = `<div class="fields"><label><span>Name</span><input value="Mara"></label><label><span>Description</span><textarea>A tall woman with short hair</textarea></label><label><span>Picture model</span><select><option>Qwen Image 2.1</option></select></label><label class="row"><input type="checkbox" checked> Lifelike</label><label class="row"><input type="checkbox"> Enhance faces</label><div class="fct"><span>Weight, kg</span><p><span class="dim">Not written</span></p></div><span class="row sd"><label class="row sd"><input type="number" value="421337"></label><button class="ib">${ic('dice')}</button></span></div>`;

export const tile = `<div class="sec cl"><div class="lb"><span>Characters</span><button class="ib">${ic('plus')}</button></div><div class="rf" style="grid-template-columns:repeat(3,1fr)"><div><button class="tile"><span class="th"></span><small>Mara</small></button></div><div><button class="tile on" aria-pressed="true"><span class="ck">In</span><span class="th"></span><small>The long named neighbour</small></button></div><div><button class="plus">${ic('plus')}</button></div></div></div>`;

export const generate = `<div class="gb gc1 gpin"><span class="pmr"><select data-pm><option>Qwen Image 2.1</option></select><select><option>1 MP, 1344 × 768</option></select><span class="row sd"><label class="row sd"><input type="number" value="421337"></label><button class="ib">${ic('dice')}</button></span><label class="kb"><input type="checkbox" checked>Enhance faces</label><button class="go it">${ic('spark')}Generate picture</button></span><small class="dim">The current picture is kept as a version</small></div>`;

export const camera = `<div class="fcam" style="position:relative;height:330px;--kw:252px;margin:0;container-type:normal"><div class="knobs" role="group" aria-label="Camera"><div class="dt cv1"><span class="lens" role="group"><button>24 mm</button><button class="on" aria-pressed="true">35 mm</button><button>50 mm</button><button>85 mm</button></span><span class="sp"></span><label class="row txs"><input type="checkbox" checked>Texture</label><label class="row txs"><input type="checkbox">ControlNet</label><button class="it">${ic('again')}Regenerate place</button></div><div class="eq"><button disabled>Back</button><button disabled>Put here</button><button>Reset</button></div><small class="dim">Drag the view to look around, hold Shift to slide, scroll to move closer. The camera stays where it is.</small></div></div>`;

export const tabs = `<div class="ct" role="tablist"><button role="tab" class="it on">${ic('image')}Picture</button><button role="tab" class="it">${ic('camera')}Camera</button></div><div class="ct vt" role="tablist"><button class="it on">${ic('image')}Picture</button><button class="it">${ic('camera')}Camera</button></div><div class="md"><button class="on">Draft</button><button>Final</button><button>Both</button></div><span class="lens"><button class="on">24 mm</button><button>35 mm</button></span>`;

export const sideTabs = `<div class="rt" role="tablist" style="position:static"><button class="on">Frame</button><button>Clip</button><button>Next</button></div>`;

export const dialog = `<h2>Delete Lamp?</h2><p>It is used in 3 frames.</p><p class="bad" role="alert"></p><div class="row end"><button>Cancel</button><button class="danger">Delete Lamp</button></div>`;
