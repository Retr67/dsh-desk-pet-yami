// DeepSeek Harness (dsh) desktop pet plugin — host half.
//
// Tracks the live agent's work status from host events and serves the pet
// sprites and the status JSON over the dsh web server. The browser half
// (dsh/client.js) renders the pet in the bottom-right corner and polls
// /desk-pet/status to switch sprites.
//
// Loaded via cordis.patch.yml (see package.json `dsh.bundle`). The host half
// is a plain Cordis plugin module: named exports `name`, `inject`, `apply`.
// It is fully dependency-free (node builtins only); the sprites travel with
// the package under assets/sprites/ and are read relative to import.meta.url.

import { readFileSync } from 'node:fs'

export const name = 'dsh-desk-pet'
export const inject = []

const SPRITE_NAMES = ['rest', 'work', 'think', 'wait', 'error', 'done', 'drag', 'greet', 'sitting', 'stand']

function spriteBytes(spriteName) {
  return readFileSync(new URL(`../assets/sprites/${spriteName}.png`, import.meta.url))
}

export function apply(ctx, config = {}) {
  let running = false
  let streaming = false
  let toolRunning = false
  let approvalCount = 0
  let errorUntil = 0
  let doneUntil = 0

  // Priority: error > wait > think > work > done > rest.
  const currentStatus = () => {
    const t = Date.now()
    if (t < errorUntil) return 'error'
    if (approvalCount > 0) return 'wait'
    if (streaming) return 'think'
    if (toolRunning || running) return 'work'
    if (t < doneUntil) return 'done'
    return 'rest'
  }

  ctx.on('agent/status', (payload) => {
    const status = payload && payload.status
    if (status === 'running') {
      running = true
    } else if (status === 'idle') {
      const wasActive = running || streaming || toolRunning || approvalCount > 0
      running = false
      streaming = false
      toolRunning = false
      approvalCount = 0
      if (wasActive) doneUntil = Date.now() + 2500
    }
  })

  ctx.on('agent/error', () => {
    errorUntil = Date.now() + 3000
  })

  // A streaming model call means the agent is "thinking".
  ctx.on('llm/stream', (options, next) => {
    streaming = true
    return next()
  })

  // A tool dispatch means the agent is "working"; the model stream that
  // produced the tool call has ended by the time it executes.
  ctx.on('tools/execute', (exec, next) => {
    streaming = false
    toolRunning = true
    const result = next()
    return Promise.resolve(result).then(
      (value) => { toolRunning = false; return value },
      (error) => { toolRunning = false; throw error },
    )
  })

  // A pending approval means the agent is "waiting" on the user.
  ctx.on('approval/request', (req, next) => {
    approvalCount = approvalCount + 1
    const result = next()
    return Promise.resolve(result).then(
      (value) => { approvalCount = Math.max(0, approvalCount - 1); return value },
      (error) => { approvalCount = Math.max(0, approvalCount - 1); throw error },
    )
  })

  // The routes only make sense under the web profile, so they ride a scoped
  // inject: the closure runs when webServer appears and never waits on it in
  // a headless profile.
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (scope) => {
      scope.webServer.register({
        kind: 'prefix',
        path: '/desk-pet/sprites',
        handler: (req, res) => {
          const url = String(req.url || '').split('?')[0]
          const name = url
            .slice('/desk-pet/sprites'.length)
            .replace(/^\//, '')
            .split('/')[0]
            .replace(/\.png$/, '')
          if (SPRITE_NAMES.indexOf(name) === -1) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
            res.end('unknown sprite')
            return
          }
          try {
            const bytes = spriteBytes(name)
            res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' })
            res.end(bytes)
          } catch {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
            res.end('sprite not found')
          }
        },
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/desk-pet/status',
        handler: (req, res) => {
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          })
          res.end(JSON.stringify({ status: currentStatus() }))
        },
      })
    })
  }
}
