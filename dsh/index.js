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

import { readFile } from 'node:fs/promises'
import { fromPanel } from './panel.js'

export const name = 'dsh-desk-pet'
export const inject = []

const SPRITE_NAMES = ['rest', 'work', 'think', 'wait', 'error', 'done', 'drag', 'greet', 'sitting', 'stand']

export function apply(ctx, config = {}) {
  // Weak membership avoids keeping session data alive. No session IDs, tool
  // arguments or content ever leave the host.
  const active = new WeakSet()
  const fallback = {}
  let running = 0, streams = 0, tools = 0, approvals = 0
  let errorUntil = 0, doneUntil = 0
  const currentStatus = () => {
    const now = Date.now()
    if (approvals) return 'wait'
    if (now < errorUntil) return 'error'
    if (tools) return 'work'
    if (streams) return 'think'
    if (running) return 'work'
    return now < doneUntil ? 'done' : 'rest'
  }

  ctx.on('agent/status', ({ agent, status } = {}) => {
    const key = agent && typeof agent === 'object' ? agent : fallback
    if (status === 'running' && !active.has(key)) {
      active.add(key)
      running++
    } else if (status === 'idle' && active.delete(key)) {
      if (!--running) doneUntil = Date.now() + 2500
    }
  })
  ctx.on('agent/error', () => { errorUntil = Date.now() + 3000 })
  ctx.on('llm/stream', (_options, next) => {
    const source = next()
    return (async function* () {
      streams++
      try { yield* source } finally { streams-- }
    })()
  })
  ctx.on('tools/execute', async (_exec, next) => {
    tools++
    try { return await next() } finally { tools-- }
  })
  ctx.on('approval/request', async (_req, next) => {
    approvals++
    try { return await next() } finally { approvals-- }
  })

  // At most one in-flight disk read per sprite. Browser caching handles reuse.
  const loading = new Map()
  function spriteBytes(sprite) {
    if (!loading.has(sprite)) {
      const path = new URL(`../assets/sprites/${sprite}.png`, import.meta.url)
      loading.set(sprite, readFile(path).finally(() => loading.delete(sprite)))
    }
    return loading.get(sprite)
  }
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (scope) => {
      // The web server outlives this plugin. Release each route on a hot disable.
      const register = route => {
        const dispose = scope.webServer.register(route)
        if (typeof dispose === 'function') scope.effect(() => dispose)
      }
      register({
        kind: 'prefix',
        path: '/desk-pet/sprites',
        handler: async (req, res) => {
          if (!['GET', 'HEAD'].includes(req.method)) {
            res.writeHead(405, { Allow: 'GET, HEAD' })
            return res.end()
          }
          const match = /^\/desk-pet\/sprites\/([a-z]+)(?:\.png)?$/.exec(String(req.url || '').split('?')[0])
          const sprite = match?.[1]
          if (!SPRITE_NAMES.includes(sprite)) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
            res.end('unknown sprite')
            return
          }
          try {
            const bytes = await spriteBytes(sprite)
            res.writeHead(200, {
              'Content-Type': 'image/png', 'Content-Length': bytes.length,
              'Cache-Control': 'private, max-age=3600',
              'Cross-Origin-Resource-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff',
            })
            res.end(req.method === 'HEAD' ? undefined : bytes)
          } catch {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
            res.end('sprite not found')
          }
        },
      })

      register({
        kind: 'exact',
        path: '/desk-pet/status',
        handler: (req, res) => {
          if (req.method !== 'GET') {
            res.writeHead(405, { Allow: 'GET' })
            return res.end()
          }
          if (!fromPanel(req, name, config.allowedOrigin)) {
            res.writeHead(403, { 'Cache-Control': 'no-store' })
            return res.end()
          }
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
