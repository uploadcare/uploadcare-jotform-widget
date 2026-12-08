// Static server for the repo root. Listens on loopback only, as both localhost (::1) and 127.0.0.1, so the stand
// (localhost) and the widget iframe (127.0.0.1) are cross-origin, like jotform.com and github.io.
import {createServer} from 'node:http'
import {readFile, stat} from 'node:fs/promises'
import {extname, join, normalize} from 'node:path'
import {fileURLToPath} from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json'}

async function handle(req, res) {
  let pathname

  try {
    pathname = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname))
  }
  catch {
    return res.writeHead(400).end('Bad request')
  }

  let path = join(ROOT, pathname)

  // No dotfiles (.git, .trail, ...): the stand may be exposed through a tunnel
  if (!path.startsWith(ROOT) || pathname.split('/').some((part) => part.startsWith('.'))) return res.writeHead(403).end()
  try {
    if ((await stat(path)).isDirectory()) path = join(path, 'index.html')
    res.writeHead(200, {'Content-Type': TYPES[extname(path)] || 'application/octet-stream'}).end(await readFile(path))
  }
  catch {
    res.writeHead(404).end('Not found')
  }
}

const listen = (port, host) => new Promise((resolve, reject) => {
  const server = createServer(handle)

  server.once('error', reject).listen(port, host, () => resolve(server))
})

export async function startServer(port) {
  const servers = await Promise.all([listen(port, '127.0.0.1'), listen(port, '::1')])

  return {close: (done) => Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve)))).then(() => done?.())}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3005

  await startServer(port)
  console.log(`Stand: http://localhost:${port}/test/stand/?publicKey=demopublickey`)
}
