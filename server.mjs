import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const distRoot = path.join(root, 'dist')
const deepSeekBase = process.env.DEEPSEEK_API_BASE_URL || 'https://api.deepseek.com'
const port = Number(process.env.PORT || 4173)

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
}

const readBody = async (request) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  return Buffer.concat(chunks)
}

const proxyDeepSeek = async (request, response) => {
  const incoming = new URL(request.url || '/', `http://${request.headers.host || '127.0.0.1'}`)
  const targetPath = incoming.pathname.replace(/^\/api\/deepseek/, '') || '/'
  const target = new URL(`${targetPath}${incoming.search}`, deepSeekBase)
  const headers = new Headers()
  for (const name of ['accept', 'authorization', 'content-type']) {
    const value = request.headers[name]
    if (value) headers.set(name, value)
  }
  const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await readBody(request)
  const upstream = await fetch(target, { method: request.method, headers, body })
  response.statusCode = upstream.status
  upstream.headers.forEach((value, name) => {
    if (['content-type', 'cache-control', 'content-length'].includes(name)) response.setHeader(name, value)
  })
  if (!upstream.body) return response.end()
  const reader = upstream.body.getReader()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    response.write(Buffer.from(value))
  }
  response.end()
}

const serveStatic = async (request, response) => {
  const incoming = new URL(request.url || '/', `http://${request.headers.host || '127.0.0.1'}`)
  const requested = decodeURIComponent(incoming.pathname)
  const relativePath = requested === '/' ? 'index.html' : requested.replace(/^\/+/, '')
  const filePath = path.resolve(distRoot, relativePath)
  if (!filePath.startsWith(`${distRoot}${path.sep}`)) {
    response.writeHead(403)
    return response.end('Forbidden')
  }
  try {
    const file = await fs.readFile(filePath)
    response.setHeader('Content-Type', contentTypes[path.extname(filePath)] || 'application/octet-stream')
    return response.end(file)
  } catch {
    if (path.extname(relativePath)) {
      response.writeHead(404)
      return response.end('Not found')
    }
    const fallback = await fs.readFile(path.join(distRoot, 'index.html'))
    response.setHeader('Content-Type', contentTypes['.html'])
    return response.end(fallback)
  }
}

const server = http.createServer(async (request, response) => {
  try {
    if ((request.url || '').startsWith('/api/deepseek')) return await proxyDeepSeek(request, response)
    return await serveStatic(request, response)
  } catch (error) {
    response.statusCode = 502
    response.setHeader('Content-Type', 'application/json; charset=utf-8')
    response.end(JSON.stringify({ error: { message: error instanceof Error ? error.message : 'Proxy request failed' } }))
  }
})

server.listen(port, '127.0.0.1', () => {
  console.log(`DeepSeek Harness is running at http://127.0.0.1:${port}`)
})
