import { useEffect, useState } from 'react'

export type Scenario = {
  id: string
  title: string
  customer: string
  prompt: string
  guideline: string
  rule: string
}
export type Message = {
  id: string
  scenarioId: string
  text: string
  createdAt: number
  status: 'queued' | 'processing' | 'done'
  reply?: string
  provider?: 'gemini' | 'simulation'
  reason?: string
}
export type Session = {
  expiresAt: number
  remaining: number
  scenarios: Scenario[]
  messages: Message[]
}

const local = ['localhost', '127.0.0.1'].includes(location.hostname)
const api = local ? 'http://localhost:3000' : 'https://promptdesk-api.gflab.dev'
export const home = local ? location.pathname : 'https://promptdesk.gflab.dev/'
export const support = local ? location.pathname : 'https://promptdesk-support.gflab.dev/'
export const inbox = (id = 'returns') => support + '#/inbox/' + id

export async function request(path: string, body?: object): Promise<Session> {
  const response = await fetch(api + path, {
    credentials: 'include',
    signal: AbortSignal.timeout(12000),
    ...(body ? {method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)} : {}),
  }).catch(() => {throw new Error('Connection interrupted. Check your network and try again.')})
  if (!response.ok) {
    if (response.status === 401) throw new Error('This session ended. Reload to start again.')
    if (response.status === 429) throw new Error('Usage limit reached. Please wait before trying again.')
    if (response.status === 409) throw new Error('Wait for the current reply, then send again.')
    throw new Error('The support service is unavailable. Please try again shortly.')
  }
  return response.json()
}

// An event can beat its POST response. Never regress from a completed reply to a queued one.
function newest(current: Session | undefined, next: Session) {
  if (!current || current.expiresAt < next.expiresAt) return next
  if (current.expiresAt > next.expiresAt) return current
  if (current.messages.length !== next.messages.length) return current.messages.length > next.messages.length ? current : next
  const stage = {queued:0, processing:1, done:2}
  const last = current.messages.at(-1)
  if (!last) return next
  return stage[last.status] > stage[next.messages.at(-1)!.status] ? current : next
}

export function useSession() {
  const [session, change] = useState<Session>()
  function setSession(next: Session) {
    change(current => newest(current, next))
  }
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [offline, setOffline] = useState(false)
  const expires = session?.expiresAt
  useEffect(() => {
    let live = true

    request('/session', {}).then(state => {
      if (live) setSession(state)
    }).catch(e => {
      if (live) setError(e.message)
    })
    return () => { live = false }
  }, [retry])

  useEffect(() => {
    if (!expires) return
    let live = true
    let poll: number | undefined
    const stream = new EventSource(api + '/events', {withCredentials:true})
    const stopPolling = () => {
      window.clearInterval(poll)
      poll = undefined
    }
    const refresh = () => {
      request('/session').then(state => {
        if (live && poll) {
          setSession(state)
          setOffline(false)
        }
      }).catch(() => { if (live && poll) setOffline(true) })
    }
    stream.onmessage = event => {
      stopPolling()
      setOffline(false)
      setSession(JSON.parse(event.data))
    }
    stream.onerror = () => {
      if (!poll) {
        poll = window.setInterval(refresh, 4000)
        refresh()
      }
    }
    const expire = window.setTimeout(() => {
      live = false
      stream.close()
      stopPolling()
      change(undefined)
      setError('Your private demo has expired. Start a new session to continue.')
    }, Math.max(0, expires - Date.now()))
    return () => {
      live = false
      stream.close()
      stopPolling()
      window.clearTimeout(expire)
    }
  }, [expires])
  return {session, setSession, error, offline, reconnect: () => { setError(''); setRetry(n => n + 1) }}
}
