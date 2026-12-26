// DeepSeek Harness (dsh) desktop pet plugin — browser half.
//
// Renders a draggable pet in the bottom-right corner and polls
// /desk-pet/status (served by the host half) to switch the sprite as the
// agent's work status changes.
//
// Hand-written in the lazy-CJS bundle protocol (window.__ModuleLoader__.load
// with a factory returning cordis-plugin exports), so no build step and no
// imports from dsh client packages — the same zero-dependency stance as the
// host half. Raw DOM + fetch only.
window.__ModuleLoader__.load({
  id: 'dsh-desk-pet',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports

    var LABEL = {
      rest: '休息中',
      work: '工作中',
      think: '思考中',
      wait: '等待中',
      error: '出错了',
      done: '完成了',
      greet: '你好呀',
      drag: '拖动中',
      sitting: '坐下了',
      stand: '站起来了',
    }

    const KEY = 'dsh.desk-pet.yami.v1'
    const sizes = [108, 170, 224]
    const clamp = (v, max) => Math.max(0, Math.min(v, Math.max(0, max)))
    const css = `
      #dsh-desk-pet-root{position:fixed;z-index:2147483000;font:13px/1.45 system-ui,"Microsoft YaHei",sans-serif;color:#fcf7e9;user-select:none;-webkit-user-select:none}
      #dsh-desk-pet-root *{box-sizing:border-box;font:inherit;letter-spacing:normal}
      #dsh-desk-pet-root [hidden]{display:none!important}
      #dsh-desk-pet-root button{appearance:none;background:none;border:0;color:inherit;cursor:pointer;border-radius:9px;padding:0;margin:0}
      #dsh-desk-pet-root button:focus-visible{outline:2px solid #f6c565;outline-offset:2px}
      #dsh-desk-pet-root .yp-pet{display:flex;flex-direction:column;align-items:center;touch-action:none;cursor:grab;gap:3px}
      #dsh-desk-pet-root .yp-pet:active{cursor:grabbing}
      #dsh-desk-pet-root img{display:block;filter:drop-shadow(0 5px 5px #15142426);height:auto;aspect-ratio:1;pointer-events:none}
      #dsh-desk-pet-root .yp-caption{display:flex;align-items:center;gap:6px;padding:5px 10px;border-radius:18px;font-size:12px;white-space:nowrap;background:#23232bf2;box-shadow:0 3px 12px #18142324;border:1px solid #ffffff35}
      #dsh-desk-pet-root .yp-caption::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--dot,#ebc77e)}
      #dsh-desk-pet-root .yp-caption::after{content:"···";font-weight:700;opacity:.72;letter-spacing:1px}
      #dsh-desk-pet-root .yp-card{position:fixed;width:min(222px,96vw);max-height:95vh;overflow:auto;background:#24242e;color:#fbf7ee;border:1px solid #ffffff29;padding:12px;border-radius:16px;box-shadow:0 10px 36px #11122540}
      #dsh-desk-pet-root .yp-head{display:flex;align-items:center;justify-content:space-between;font-weight:650;color:#f3d38e;margin:0 0 6px 5px}
      #dsh-desk-pet-root .yp-card button{min-height:32px;padding:5px 8px;text-align:left}
      #dsh-desk-pet-root .yp-card button:hover{background:#ffffff15}
      #dsh-desk-pet-root .yp-sizes{display:flex;gap:3px;background:#15151c;padding:3px;border-radius:11px;margin:0 0 6px}
      #dsh-desk-pet-root .yp-sizes button{flex:1;text-align:center}
      #dsh-desk-pet-root .yp-sizes [aria-pressed=true]{background:#f3d38e;color:#2a231a;font-weight:650}
      #dsh-desk-pet-root .yp-line{width:100%;display:flex;justify-content:space-between;align-items:center}
      #dsh-desk-pet-root .yp-line[aria-pressed]::after{content:"关";font-size:12px;color:#ccc7cd}
      #dsh-desk-pet-root .yp-line[aria-pressed=true]::after{content:"开";color:#f3d38e}
      #dsh-desk-pet-root .yp-foot{border-top:1px solid #ffffff18;margin-top:6px;padding:9px 6px 0;font-size:11px;color:#c3bec8}
    `

    function apply(ctx) {
      function el(tag, cls, text, parent) {
        const node = document.createElement(tag)
        if (cls) node.className = cls
        if (text) node.textContent = text
        if (tag === 'button') node.type = 'button'
        parent.appendChild(node)
        return node
      }

      let prefs = {}
      try { prefs = JSON.parse(localStorage.getItem(KEY)) || {} } catch {}
      let width = sizes.includes(prefs.width) ? prefs.width : sizes[1]
      let compact = prefs.compact === true
      let auto = prefs.auto === true
      let pos = Number.isFinite(prefs.x) && Number.isFinite(prefs.y)
        ? { x: clamp(prefs.x, 1), y: clamp(prefs.y, 1) } : null
      function save() {
        try { localStorage.setItem(KEY, JSON.stringify({ width, compact, auto, ...pos })) }
        catch { hint.textContent = '浏览器未允许保存，本页仍可使用。' }
      }

      const root = el('div', '', '', document.body)
      root.id = 'dsh-desk-pet-root'
      el('style', '', css, root)
      const pet = el('button', 'yp-pet', '', root)
      pet.title = '点击设置 · 拖动移位 · 方向键微调'
      pet.setAttribute('aria-controls', 'yp-menu')
      const img = el('img', '', '', pet)
      img.alt = ''
      img.draggable = false
      const label = el('span', 'yp-caption', '', pet)
      const panel = el('div', 'yp-card', '', root)
      panel.id = 'yp-menu'
      panel.hidden = true
      panel.setAttribute('role', 'group')
      panel.setAttribute('aria-label', '桌宠设置')
      const head = el('div', 'yp-head', 'Yami  ·  桌宠设置', panel)
      const close = el('button', '', '×', head)
      close.setAttribute('aria-label', '关闭设置')
      const sizeRow = el('div', 'yp-sizes', '', panel)
      sizeRow.setAttribute('role', 'group')
      sizeRow.setAttribute('aria-label', '桌宠大小')
      const controls = sizes.map((value, i) => {
        const b = el('button', '', ['小', '标准', '大'][i], sizeRow)
        b.onclick = () => { width = value; compact = false; idleSince = Date.now(); save(); render() }
        return b
      })
      const minimize = el('button', 'yp-line', '', panel)
      const quiet = el('button', 'yp-line', '空闲 30 秒自动收起', panel)
      const reset = el('button', 'yp-line', '回到右下角', panel)
      const hint = el('div', 'yp-foot', '拖动移位 · 只在此浏览器保存', panel)

      let alive = true, status = 'rest', offline = false
      let idleSince = Date.now(), wakeUntil = 0, greetUntil = Date.now() + 2600
      let drag = null, suppressClick = false, shown = ''
      let timer, clock, request, failures = 0
      const area = () => [innerWidth - pet.offsetWidth, innerHeight - pet.offsetHeight]
      function place() {
        const [dx, dy] = area()
        const x = pos ? pos.x * dx : dx - 20
        const y = pos ? pos.y * dy : dy - 20
        root.style.left = clamp(x, dx) + 'px'
        root.style.top = clamp(y, dy) + 'px'
        if (!panel.hidden) {
          const r = pet.getBoundingClientRect()
          const w = panel.offsetWidth, h = panel.offsetHeight
          const left = r.left >= w + 10 ? r.left - w - 8 : r.right + 8
          panel.style.left = clamp(left, innerWidth - w) + 'px'
          panel.style.top = clamp(r.bottom - h, innerHeight - h) + 'px'
        }
      }
      function render() {
        if (!alive) return
        clearTimeout(clock)
        const now = Date.now()
        const idle = status === 'rest'
        const hidden = compact || (auto && idle && now - idleSince >= 30000)
        const state = drag?.moving ? 'drag' : now < greetUntil && idle ? 'greet'
          : now < wakeUntil && !['wait','error'].includes(status) ? 'stand'
          : idle && now - idleSince >= 8000 ? 'sitting' : status
        img.hidden = hidden
        img.style.width = 'min(' + width + 'px, 55vw, 65vh)'
        if (!hidden && shown !== state) {
          shown = state
          img.src = '/desk-pet/sprites/' + state + '.png'
        }
        const text = offline ? '重连中' : LABEL[state]
        if (label.textContent !== text) label.textContent = text
        label.style.setProperty('--dot', offline || status === 'error' ? '#ff928c'
          : status === 'wait' ? '#ffc462' : idle ? '#dfc88c' : '#85ddbf')
        pet.setAttribute('aria-label', 'Yami · ' + text + '，打开桌宠设置')
        pet.setAttribute('aria-expanded', String(!panel.hidden))
        minimize.textContent = hidden ? '展开桌宠' : '只显示状态条'
        quiet.setAttribute('aria-pressed', String(auto))
        controls.forEach((b, i) => b.setAttribute('aria-pressed', String(sizes[i] === width)))
        place()
        const at = [greetUntil, wakeUntil, idle && idleSince + 8000, auto && idle && idleSince + 30000]
          .filter(t => t > now).sort((a, b) => a - b)[0]
        if (at && !document.hidden) clock = setTimeout(render, at - now + 1)
      }
      function menu(open, focus = true) {
        panel.hidden = !open
        render()
        if (focus) (open ? controls[sizes.indexOf(width)] : pet).focus({ preventScroll: true })
      }
      close.onclick = () => menu(false)
      minimize.onclick = () => { compact = !img.hidden; if (!compact) idleSince = Date.now(); save(); menu(false) }
      quiet.onclick = () => { auto = !auto; save(); render() }
      reset.onclick = () => { pos = null; save(); menu(false) }
      pet.onclick = e => {
        if (!suppressClick || !e.detail) menu(panel.hidden)
        suppressClick = false
      }
      pet.oncontextmenu = e => { e.preventDefault(); menu(true) }
      function move(x, y) {
        const [dx, dy] = area()
        pos = { x: clamp(x / Math.max(1, dx), 1), y: clamp(y / Math.max(1, dy), 1) }
        place()
      }
      pet.onpointerdown = e => {
        if (e.button !== 0 || drag) return
        const rect = pet.getBoundingClientRect()
        suppressClick = false
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: rect.left, top: rect.top }
        try { pet.setPointerCapture(e.pointerId) } catch {}
      }
      pet.onpointermove = e => {
        if (drag?.id !== e.pointerId) return
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y
        if (!drag.moving) {
          if (Math.hypot(dx, dy) < 5) return
          drag.moving = true
          suppressClick = true
          menu(false, false)
        }
        move(drag.left + dx, drag.top + dy)
      }
      pet.onpointerup = pet.onpointercancel = pet.onlostpointercapture = e => {
        if (drag?.id !== e.pointerId) return
        if (drag.moving) save()
        drag = null
        render()
      }
      root.onkeydown = e => {
        if (e.key === 'Escape' && !panel.hidden) { e.preventDefault(); menu(false); return }
        const steps = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }
        if (e.target !== pet || !Object.hasOwn(steps, e.key)) return
        e.preventDefault()
        const r = pet.getBoundingClientRect()
        const [x, y] = steps[e.key]
        move(r.left + x * 10, r.top + y * 10)
        save()
      }
      function outside(e) { if (!panel.hidden && !root.contains(e.target)) menu(false, false) }
      async function poll() {
        if (!alive || document.hidden || request) return
        request = new AbortController()
        const signal = AbortSignal.any([request.signal, AbortSignal.timeout(5000)])
        try {
          const res = await fetch('/desk-pet/status', { headers: { 'X-DSH-Plugin': 'dsh-desk-pet' }, signal })
          if (!res.ok) throw new Error()
          const data = await res.json()
          if (!['rest','work','think','wait','error','done'].includes(data?.status)) throw new Error()
          if (data.status !== status) {
            if (status === 'rest' && Date.now() - idleSince >= 8000) wakeUntil = Date.now() + 700
            if (data.status === 'rest') idleSince = Date.now()
            status = data.status
          }
          failures = 0
          offline = false
        } catch {
          if (!request.signal.aborted) offline = ++failures >= 2
        } finally {
          request = null
          if (alive && !document.hidden) {
            render()
            const delay = failures ? Math.min(15000, 1200 * 2 ** Math.min(4, failures))
              : status === 'rest' ? 1600 : 800
            timer = setTimeout(poll, delay)
          }
        }
      }
      function visibility() {
        clearTimeout(clock)
        clearTimeout(timer)
        if (document.hidden) request?.abort()
        else { render(); poll() }
      }
      document.addEventListener('pointerdown', outside, true)
      document.addEventListener('visibilitychange', visibility)
      window.addEventListener('resize', place)
      render()
      poll()
      ctx.effect?.(() => () => {
        alive = false
        clearTimeout(timer)
        clearTimeout(clock)
        request?.abort()
        document.removeEventListener('pointerdown', outside, true)
        document.removeEventListener('visibilitychange', visibility)
        window.removeEventListener('resize', place)
        root.remove()
      }, 'dsh-desk-pet: overlay')
    }

    exports.apply = apply
    exports.inject = []
    return module.exports
  },
})
