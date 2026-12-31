import { lazy, Suspense, useEffect, useState } from 'react'

import { ArrowRight, BookOpen, Check, FileCheck2, MessagesSquare, Sparkles, UserRound } from 'lucide-react'
import { home, support } from './api'
import mark from './mark.svg'
import './theme.css'

const Workspace = lazy(() => import('./workspace'))
function Landing() {
  return <div className="landing">
    <header className="mast wrap">
      <span className="brand"><img src={mark} alt="" width="38" height="38"/>PromptDesk</span>
      <a href="#how">How it works <ArrowRight size={16}/></a>
    </header>
    <main className="wrap">
      <section className="hero">
        <div className="intro">
          <div className="eyebrow"><span/> Customer support copilot</div>
          <h1>AI replies that<br/><em>follow your rules.</em></h1>
          <p>Give your support team a first draft they can check. PromptDesk uses your policies to write replies and shows the guideline behind each one.</p>
          <button className="primary" onClick={() => {location.hash='/dashboard'}}>Try Live Demo <ArrowRight size={20}/></button>
          <small>No sign-up · Private 30-minute workspace</small>
        </div>
        <div className="illustration">
          <div className="example">
            <div className="window"><BookOpen size={20}/> Folio Books <span>Example</span></div>
            <div className="sample">
              <span className="who"><UserRound size={17}/></span>
              <div><strong>Customer</strong><p>I bought a paperback 12 days ago. It’s unread. Can I return it?</p></div>
            </div>
            <div className="sample">
              <span className="who bot"><Sparkles size={17}/></span>
              <div><strong>Suggested reply</strong><p>Yes! Unread books can be returned within 30 days of delivery. Could you share your order number so I can arrange a prepaid label?</p></div>
            </div>
            <div className="policy"><FileCheck2 size={19}/> Returns policy <Check size={16}/></div>
          </div>
          <svg className="burst" aria-hidden="true" viewBox="0 0 80 80">
            <path d="M37 4q4 32 36 34-32 4-36 37Q34 42 2 38 34 36 37 4Z" fill="#e0fa95" stroke="#173e35" strokeWidth="2.5"/>
            <path d="M67 1q0 13 13 13-13 1-13 14-1-13-14-14Q66 14 67 1" fill="#173e35"/>
          </svg>
        </div>
      </section>
      <section id="how" className="how">
        <h2>Inside the demo</h2>
        <div className="steps">
          <article><BookOpen/><h3>Explore a bookstore</h3><p>Step into Folio Books, a fictional shop with sample customers and everyday support requests.</p></article>
          <article><FileCheck2/><h3>Inspect the guidelines</h3><p>See what qualifies for a return, when to investigate a shipment and how to handle damage.</p></article>
          <article><MessagesSquare/><h3>Test a reply</h3><p>Send a sample question or change the details. Compare the draft with the rule it should follow.</p></article>
        </div>
      </section>
    </main>
    <footer className="wrap">PromptDesk<span>Personal portfolio project · Guilherme Ferreira</span></footer>
  </div>
}
const route = () => location.hash.split('/').slice(1)
export default function App() {
  const [[page, id], navigate] = useState(route)
  const current = page || (location.origin + '/' === support ? 'inbox' : '')
  useEffect(() => {
    const update = () => {
      navigate(route())
      if (location.hash !== '#how') window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    document.title = current ? 'PromptDesk · Folio Books' : 'PromptDesk · AI customer support'
    if (location.origin + '/' === home && current === 'inbox') location.replace(support + location.hash)
  }, [current])
  if (!current) return <Landing/>
  return <Suspense fallback={<p className="center">Opening your demo…</p>}><Workspace page={current} id={id}/></Suspense>
}
