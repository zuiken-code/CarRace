import { DatabaseSync } from 'node:sqlite'
import type { Connect } from 'vite'
import worker, { MAX_BODY, type Database } from './index.ts'

// npm run dev / preview では同一の Worker を Node の組み込み SQLite で動かす。
export function sqliteAdapter(sqlite: DatabaseSync): Database {
  return {
    prepare(sql) {
      const statement = sqlite.prepare(sql)
      return {
        bind: (...args) => ({ run: async () => statement.run(...args), all:async () => ({ results:statement.all(...args) }) }),
        run: async () => statement.run(),
        all: async () => ({ results: statement.all() }),
      }
    },
  }
}

export function serveRanking(server: { middlewares: Connect.Server, httpServer: { once(event: 'close', listener: () => void): unknown } | null }) {
  const db = new DatabaseSync(process.env.NODE_ENV === 'test' ? ':memory:' : 'ranking.local')
  const DB = sqliteAdapter(db)
  server.httpServer?.once('close', () => db.close())
  server.middlewares.use('/api', async (req, res) => {
    try {
      const chunks: Buffer[] = []
      let length = 0
      for await (const chunk of req) {
        length += chunk.length
        if (length > MAX_BODY) {
          res.writeHead(413).end()
          return
        }
        chunks.push(chunk)
      }
      const headers = new Headers()
      for (const field of ['content-type', 'origin']) {
        const value = req.headers[field]
        if (typeof value === 'string') headers.set(field, value)
      }
      headers.set('content-length', String(length))
      const url = new URL('/api' + req.url, 'http://' + req.headers.host)
      const request = new Request(url, {
        headers, method: req.method, body: length ? Buffer.concat(chunks).toString('utf8') : undefined,
      })
      const response = await worker.fetch(request, { DB })
      response.headers.forEach((value, key) => res.setHeader(key, value))
      res.writeHead(response.status).end(await response.text())
    } catch {
      res.writeHead(400).end()
    }
  })
}
