import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const dir = process.argv[2] ?? 'dist/client'
const urls = readdirSync(dir, { recursive: true })
  .map((file) => file.replaceAll('\\', '/'))
  .filter(
    (file) =>
      !file.startsWith('.') &&
      !['_headers', 'sw.js', '404.html', 'vinext-client-entry-manifest.json'].includes(file) &&
      !file.includes('LICENSE') &&
      statSync(dir + '/' + file).isFile(),
  )

// The App Router embeds its initial state in inline scripts. Trust only this build's scripts.
const scripts = new Set()
for (const file of ['index.html', '404.html']) {
  const html = readFileSync(dir + '/' + file, 'utf8')
  for (const [, source] of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) {
    if (source) scripts.add("'sha256-" + createHash('sha256').update(source).digest('base64') + "'")
  }
}
const headers = readFileSync('public/_headers', 'utf8').replace(
  "script-src 'self'",
  "script-src 'self' " + [...scripts].join(' '),
)
writeFileSync(dir + '/_headers', headers)

const hash = createHash('sha256')
for (const url of urls) hash.update(url).update(readFileSync(dir + '/' + url))
const version = hash.digest('hex').slice(0, 16)
const files = urls.map((url) => (url === 'index.html' ? '/' : '/' + url))
writeFileSync(
  dir + '/sw.js',
  `
const cacheName='slideworm-${version}'
const files=${JSON.stringify(files)}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName)
  await cache.addAll(files.map(path=>new Request(path,{cache:'reload'})))
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) {
    if(key.startsWith('slideworm-')&&key!==cacheName) await caches.delete(key)
  }
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url)
  if(event.request.method!=='GET'||url.origin!==location.origin)return
  const path=url.pathname==='/index.html'?'/':url.pathname
  event.respondWith((async()=>{
    // The entry page and icons keep their URLs across releases. Keep the complete offline build intact.
    if(path==='/'||path.endsWith('.svg')) {
      const fresh=await fetch(event.request,{cache:'no-cache',signal:AbortSignal.timeout(4000)}).catch(()=>null)
      if(fresh?.ok)return fresh
      return (await caches.match(path,{cacheName}))||fresh||Response.error()
    }
    return (await caches.match(path,{cacheName}))||fetch(event.request)
  })())
})
`,
)
