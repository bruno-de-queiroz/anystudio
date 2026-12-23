/* Launcher only. The storyboard itself is served from /anystudio/app/ in one window that is never rebuilt:
   it fills the main area of the App view, or opens large over ComfyUI. */
import { app } from '/scripts/app.js'

const BOX = 'max-width:none;max-height:none;padding:0;background:#171718;overflow:hidden;'
const LARGE = BOX + 'width:98vw;height:95vh;margin:auto;border:1px solid #3c3d42;border-radius:10px'
let win, frame, node, large = false, place = ''
function build() {
  win = document.createElement('dialog')
  win.setAttribute('aria-label', 'AnyStudio')
  frame = document.createElement('iframe')
  frame.title = 'AnyStudio'
  frame.allow = 'fullscreen'
  frame.style.cssText = 'width:100%;height:100%;border:0;display:block;color-scheme:dark'
  frame.onload = tell
  win.addEventListener('close', () => { if (large && !win.open) { large = false; place = ''; dock() } })
  win.append(frame)
  document.body.append(win)
}
const film = (n) => n?.widgets?.find((w) => w.name === 'project')
const ours = () => app.graph?.nodes?.find((n) => n.comfyClass === 'AnyStudio')
const tell = () => frame.contentWindow.postMessage({ storyboard: 'docked', on: !large }, location.origin)

/* show the film of this node; the window keeps its state when it is the same film */
function use(n) {
  if (!win) build()
  node = n
  const id = film(node)?.value
  if (!frame.src) frame.src = '/anystudio/app/index.html' + (id ? '?film=' + encodeURIComponent(id) : '')
  else frame.contentWindow.postMessage({ storyboard: id ? 'open' : 'which', id }, location.origin)
}

function open(from) {
  use(from?.comfyClass === 'AnyStudio' ? from : ours())
  if (!large) {
    large = true
    if (win.open) win.close()
    win.style.cssText = LARGE
    win.showModal()
    tell()
  }
  frame.focus()
}

/* the free part of the App view: below ComfyUI's own switch, above an image feed if there is one */
function area() {
  const at = (id) => document.querySelector(`[data-testid="${id}"]`)
  const main = at('linear-center-panel')
  if (!main?.offsetParent || at('linear-arrange-preview') || at('builder-footer-nav') || !ours()) return null
  const a = main.getBoundingClientRect(), side = at('linear-right-panel')?.getBoundingClientRect()
  const bar = [...main.querySelectorAll('button')].find((b) => b.offsetParent)?.getBoundingClientRect()
  const top = bar && bar.bottom < a.top + 90 ? bar.bottom + 8 : a.top
  const feed = document.querySelector('.pysssss-image-feed-menu')?.parentElement?.getBoundingClientRect()
  const right = side?.width ? Math.max(a.right, side.right) : a.right
  const bottom = feed?.height && feed.top > top + 200 && feed.top < a.bottom ? feed.top : a.bottom
  return right - a.left > 200 && bottom - top > 200 ? [a.left, top, right - a.left, bottom - top].map(Math.round) : null
}

function dock() {
  if (large) return
  const r = area(), now = r ? r.join() : ''
  if (r && node !== ours()) use(ours())
  if (now === place && (!r || win.open)) return
  place = now
  if (!r) { if (win?.open) win.close(); return }
  win.style.cssText = BOX + `position:fixed;margin:0;border:0;border-top:1px solid #3c3d42;z-index:22;left:${r[0]}px;top:${r[1]}px;width:${r[2]}px;height:${r[3]}px`
  if (!win.open) {
    const had = document.activeElement
    win.show()
    had?.focus?.({ preventScroll: true })
  }
  tell()
}
setInterval(dock, 250)
addEventListener('resize', dock)

addEventListener('message', (e) => {
  if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin) return
  if (e.data?.storyboard === 'close' && large) win.close()
  if (e.data?.storyboard === 'large') open(node)
  if (e.data?.storyboard === 'project' && film(node)) {
    film(node).value = e.data.id
    app.graph?.setDirtyCanvas(true, true)
  }
})

/* the logo on the top bar button, and in the Apps list, where ComfyUI leaves an empty place for an icon */
const style = document.createElement('style')
style.textContent = `.anystudio-logo,
span:has(> .tree-explorer-node-icon):has(+ div [data-testid$="/AnyStudio.app.json"]) { background: url(/anystudio/app/logo.svg) center / contain no-repeat }
.anystudio-logo { display: inline-block; width: 16px; height: 16px }`
document.head.append(style)

app.registerExtension({
  name: 'AnyStudio',
  commands: [{ id: 'AnyStudio.Open', label: 'Open AnyStudio', icon: 'pi pi-video', function: () => open() }],
  menuCommands: [{ path: ['Extensions'], commands: ['AnyStudio.Open'] }],
  actionBarButtons: [{ icon: 'anystudio-logo', label: 'AnyStudio', tooltip: 'Open AnyStudio', onClick: () => open() }],
  nodeCreated(n) {
    if (n.comfyClass !== 'AnyStudio') return
    const b = document.createElement('button')
    b.textContent = 'Open AnyStudio'
    b.style.cssText = 'width:100%;height:38px;border:0;border-radius:6px;background:#f2ff59;color:#1b1d05;font:600 14px Inter,sans-serif;cursor:pointer'
    b.onclick = () => open(n)
    n.addDOMWidget('open', 'storyboard_open', b, { serialize: false, getMinHeight: () => 42, getMaxHeight: () => 42 })
  }
})
