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

    function apply(ctx) {
      var root = document.createElement('div')
      root.setAttribute('id', 'dsh-desk-pet-root')
      root.style.cssText =
        'position:fixed;right:20px;bottom:20px;z-index:2147483000;' +
        'display:flex;flex-direction:column;align-items:center;gap:2px;' +
        'user-select:none;-webkit-user-select:none;touch-action:none;cursor:grab;'

      var img = document.createElement('img')
      img.style.cssText =
        'width:170px;height:auto;display:block;' +
        'filter:drop-shadow(0 6px 14px rgba(0,0,0,.28));'
      img.setAttribute('alt', '桌宠')
      img.setAttribute('draggable', 'false')

      var caption = document.createElement('div')
      caption.style.cssText =
        'font:11px/1.2 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;' +
        'color:#666;background:rgba(255,255,255,.9);border:1px solid rgba(0,0,0,.06);' +
        'border-radius:999px;padding:2px 8px;'

      root.appendChild(img)
      root.appendChild(caption)
      document.body.appendChild(root)

      var status = 'greet'
      var greeting = true
      var dragging = false
      var pos = null
      var dragState = null
      var idleSince = 0
      var wakeUntil = 0
      var SIT_AFTER_MS = 8000
      var WAKE_MS = 700

      // 空闲久了自动坐下；一有活动先站起（stand）再切活动姿态
      function displayedName() {
        if (dragging) return 'drag'
        if (greeting) return 'greet'
        if (Date.now() < wakeUntil) return 'stand'
        if (status === 'rest') {
          if (idleSince && (Date.now() - idleSince) >= SIT_AFTER_MS) return 'sitting'
          return 'rest'
        }
        return status
      }

      function render() {
        var name = displayedName()
        img.src = '/desk-pet/sprites/' + name + '.png'
        caption.textContent = LABEL[name] || name
        root.style.cursor = dragging ? 'grabbing' : 'grab'
        if (pos) {
          root.style.left = Math.max(0, pos.x) + 'px'
          root.style.top = Math.max(0, pos.y) + 'px'
          root.style.right = 'auto'
          root.style.bottom = 'auto'
        } else {
          root.style.left = 'auto'
          root.style.top = 'auto'
          root.style.right = '20px'
          root.style.bottom = '20px'
        }
      }

      function poll() {
        fetch('/desk-pet/status')
          .then(function (r) { return r.json() })
          .then(function (j) {
            if (j && typeof j.status === 'string') {
              var prev = status
              status = j.status
              if (status !== 'rest') {
                if (prev === 'rest' && idleSince && (Date.now() - idleSince) >= SIT_AFTER_MS) {
                  wakeUntil = Date.now() + WAKE_MS
                }
                idleSince = 0
              } else if (prev !== 'rest') {
                idleSince = Date.now()
              }
              render()
            }
          })
          .catch(function () {})
      }

      function onDown(e) {
        if (e.button !== 0) return
        var rect = root.getBoundingClientRect()
        dragState = { ox: e.clientX - rect.left, oy: e.clientY - rect.top }
        dragging = true
        render()
        try { root.setPointerCapture(e.pointerId) } catch (_) {}
      }

      function onMove(e) {
        if (!dragState) return
        pos = { x: e.clientX - dragState.ox, y: e.clientY - dragState.oy }
        render()
      }

      function onUp() {
        dragState = null
        dragging = false
        render()
      }

      root.addEventListener('pointerdown', onDown)
      root.addEventListener('pointermove', onMove)
      root.addEventListener('pointerup', onUp)
      root.addEventListener('pointercancel', onUp)

      var greetTimer = setTimeout(function () { greeting = false; render() }, 2600)
      var pollTimer = setInterval(poll, 600)

      render()
      poll()

      // Cordis effect: remove every DOM side effect on plugin disposal
      // (HMR, profile reload).
      if (typeof ctx.effect === 'function') {
        ctx.effect(function () {
          return function () {
            clearTimeout(greetTimer)
            clearInterval(pollTimer)
            root.removeEventListener('pointerdown', onDown)
            root.removeEventListener('pointermove', onMove)
            root.removeEventListener('pointerup', onUp)
            root.removeEventListener('pointercancel', onUp)
            if (root.parentNode) root.parentNode.removeChild(root)
          }
        }, 'dsh-desk-pet: overlay')
      }
    }

    exports.apply = apply
    exports.inject = []
    return module.exports
  },
})
