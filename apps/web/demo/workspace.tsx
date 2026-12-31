import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, BookOpen, Clock3, FileCheck2, History, Inbox, LayoutDashboard, LoaderCircle, MessageCircle, PackageOpen, RotateCcw, Send, Settings2, Sparkles, Truck, Undo2 } from 'lucide-react'
import { home, inbox, request, useSession, type Message, type Scenario, type Session } from './api'
import mark from './mark.svg'

const links = [
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['inbox', 'Support inbox', Inbox],
  ['guidelines', 'Guidelines', FileCheck2],
  ['history', 'History', History],
  ['settings', 'Settings', Settings2],
] as const
const clock = new Intl.DateTimeFormat(undefined, {hour:'numeric', minute:'2-digit'})

function Symbol({id}: {id: string}) {
  const Icon = id === 'returns' ? Undo2 : id === 'shipping' ? Truck : PackageOpen
  return <span className={'symbol '+id}><Icon size={21}/></span>
}

function HistoryList({session}: {session: Session}) {
  if (!session.messages.length) return <div className="empty"><MessageCircle/> Your first conversation will appear here.</div>
  return <div className="panel">
    {session.messages.toReversed().map(m => {
      const item = session.scenarios.find(s => s.id === m.scenarioId)!
      return <a className="row" key={m.id} href={inbox(m.scenarioId) + '/' + m.id}>
        <Symbol id={item.id}/><div><strong>{item.customer}</strong><p className="excerpt">{m.text}</p></div>
        <small>{clock.format(m.createdAt)}</small><ArrowRight size={16}/>
      </a>
    })}
  </div>
}

function Overview({session, rules}: {session: Session, rules: boolean}) {
  return <>
    {rules ? <><h1>Guidelines</h1><p>Each scenario gives the assistant a specific store policy. Try changing the customer’s question to test its limits.</p></> :
      <section className="welcome">
        <div><div className="kicker"><BookOpen size={17}/> Folio Books · Sample bookstore</div>
        <h1>Welcome to your demo</h1>
        <p>Play the customer, then review the assistant’s draft against the store policy.</p>
        <a className="primary" href={inbox()}>Open support inbox <ArrowRight size={18}/></a></div>
        <div className="books" aria-hidden="true"><i/><i/><i/></div>
      </section>}
    {!rules && <h2>Try a scenario</h2>}
    <div className="panel scenarios">
      {session.scenarios.map(s => <div className="row" key={s.id}>
        <Symbol id={s.id}/><div><strong>{rules ? s.guideline : s.title}</strong>
        <p>{rules ? s.rule : s.prompt}</p></div>
        <a href={inbox(s.id)}>Try scenario <ArrowRight size={16}/></a>
      </div>)}
    </div>
    {!rules && <><h2>Session history</h2><HistoryList session={session}/></>}
  </>
}

function Settings({session}: {session: Session}) {
  const rows = [
    ['Organization', 'Folio Books · Fictional online bookstore'],
    ['Drafting', 'Gemini drafts responses for review. Simulated examples are labeled when generation is unavailable.'],
    ['Policy selection', 'You choose the scenario. Each scenario has one fixed guideline.'],
    ['Customer delivery', 'Disabled. No messages are sent to customers.'],
    ['Demo limits', session.remaining+' of 12 messages left · 600 characters each · 1 draft at a time'],
    ['Session', 'Temporary workspace ending at '+ clock.format(session.expiresAt) + '. Reset to clear your demo early.'],
  ]
  return <><h1>Settings</h1><p>Support configuration is read-only in the public demo.</p>
    <dl className="panel">{rows.map(([key,value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></>
}

function Exchange({message, scenario}: {message: Message, scenario: Scenario}) {
  const pending = message.status !== 'done'
  return <article id={message.id} className="exchange">
    <strong>{scenario.customer} <small>{clock.format(message.createdAt)}</small></strong>
    <p dir="auto">{message.text}</p>
    <div aria-live="polite" data-provider={message.provider}>
      {pending ? <strong><LoaderCircle className="spin" size={18}/>{message.status === 'queued' ? 'Queued…' : 'Drafting a reply…'}</strong> :
      <><strong><Sparkles size={17}/>{message.provider === 'gemini' ? 'Gemini draft' : 'Simulated reply'}</strong>{message.reason && <small>{message.reason}</small>}<p dir="auto">{message.reply}</p></>}
    </div>
  </article>
}

type Props = {session: Session, update: (s:Session) => void}
function Desk({session, scenario, update}: Props & {scenario:Scenario}) {
  const messages = session.messages.filter(m => m.scenarioId === scenario.id)
  const [text, write] = useState(messages.length ? '' : scenario.prompt)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const token = useRef('')
  const pending = session.messages.some(m => m.status !== 'done')
  const scroll = useRef<HTMLDivElement>(null)
  const anchor = location.hash.split('/')[3]
  useEffect(() => {
    const box = scroll.current
    const target = anchor && document.getElementById(anchor)
    if (box) box.scrollTop = target ? target.offsetTop : box.scrollHeight
  }, [anchor, messages.length, pending])
  async function send(e: FormEvent) {
    e.preventDefault()
    if (!text.trim() || sending || pending || !session.remaining) return
    setError('')
    setSending(true)
    token.current ||= crypto.randomUUID()
    try {
      const result = await request('/messages', {text:text.trim(), scenarioId:scenario.id, id:token.current})
      if (anchor) location.replace(inbox(scenario.id))
      update(result)
      write('')
      token.current = ''
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSending(false)
    }
  }
  return <>
    <h1>Support inbox</h1>
    <nav aria-label="Scenarios" className="tabs">
      {session.scenarios.map((s,i) => <a key={s.id} aria-current={s.id === scenario.id ? 'page' : undefined} href={inbox(s.id)}>{['Returns','Shipping','Damage'][i]}</a>)}
    </nav>
    <div className="desk">
      <aside className="panel"><div className="kicker"><FileCheck2 size={17}/> Active guideline</div>
        <h2>{scenario.guideline}</h2><p>{scenario.rule}</p>
      </aside>
      <section className="panel">
        <header><Symbol id={scenario.id}/><div><strong>{scenario.title}</strong><small>{scenario.customer} · Sample customer</small></div></header>
        <div className="thread" ref={scroll}>
          {messages.length ? messages.map(m => <Exchange key={m.id} message={m} scenario={scenario}/>) :
          <p className="hint">Send the sample message or edit it to see how the guideline shapes the reply.</p>}
        </div>
        <form onSubmit={send}>
          <label htmlFor="question">Customer message</label>
          <textarea id="question" autoComplete="off" name="question" rows={3} required maxLength={600} value={text}
            placeholder="Ask another question about this scenario…"
            onChange={e => {write(e.target.value); token.current = ''}} disabled={sending}/>
          <small>Use fictional details only. Messages may be sent to Google Gemini.</small>
          <div className="actions"><small>{session.remaining ? session.remaining+' messages left' : 'Reset to continue'}</small>
            <button className="primary" disabled={pending || sending || !session.remaining || !text.trim()}>{sending ? 'Sending…' : pending ? 'Working…' : 'Send message'} <Send size={16}/></button>
          </div>
          {error && <p role="alert">{error}</p>}
        </form>
      </section>
    </div>
  </>
}

function Reset({update}: Pick<Props,'update'>) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function reset() {
    setBusy(true)
    try {
      update(await request('/reset', {}))
      dialog.current?.close()
    } catch(e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  return <>
    <button className="subtle" onClick={() => {setError(''); dialog.current?.showModal()}}><RotateCcw size={15}/> Reset demo</button>
    <dialog ref={dialog} aria-labelledby="confirm">
      <h2 id="confirm">Reset your demo?</h2><p>This clears your conversation history and opens a fresh workspace.</p>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
        <button disabled={busy} className="primary" onClick={reset}>{busy ? 'Resetting…' : 'Start over'}</button>
      </div>
    </dialog>
  </>
}

export default function Workspace({page,id}: {page:string, id?:string}) {
  const {session, setSession, error, reconnect, offline} = useSession()
  if (!session) return <div className="center" role="status">
    {error ? <>{error}<button className="primary" onClick={reconnect}>Try again</button></> : 'Opening your demo…'}
  </div>
  const scenario = session.scenarios.find(s => s.id === id) || session.scenarios[0]
  return <div className="workspace">
    <a className="skip" href="#content" onClick={e => {e.preventDefault(); document.getElementById('content')?.focus()}}>Skip to content</a>
    <header className="bar"><a href={home} className="brand"><img src={mark} alt="" width="34" height="34"/>PromptDesk</a>
      <span><Clock3 size={16}/> Ends at {clock.format(session.expiresAt)}</span><Reset update={setSession}/>
    </header>
    <div className="shell">
      <nav aria-label="Workspace" className="sidebar">
        <div><BookOpen size={20}/>Folio Books</div>
        {links.map(([key,name,Icon]) => <a key={key} aria-current={page===key ? 'page' : undefined}
          href={key === 'inbox' ? inbox() : home+'#/'+key}><Icon size={19}/>{name}</a>)}
      </nav>
      <main id="content" tabIndex={-1}>
        {offline && <p role="alert">Connection interrupted. Reconnecting…</p>}
        {page === 'inbox' ? <Desk key={scenario.id+session.expiresAt} session={session} scenario={scenario} update={setSession}/> :
         page === 'settings' ? <Settings session={session}/> :
         page === 'history' ? <><h1>History</h1><p>Revisit your messages from this demo session.</p><HistoryList session={session}/></> :
         <Overview session={session} rules={page === 'guidelines'}/>}
      </main>
    </div>
  </div>
}
