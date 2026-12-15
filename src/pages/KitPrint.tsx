import { Link, useParams } from 'react-router'
import { Logomark } from '../components/brand'

// Printable parts of the Scam Night kit: /kit/script (host run sheet) and /kit/card (fridge card).
// Light paper theme on screen and in print; the toolbar hides when printing.
export default function KitPrint() {
  const { doc } = useParams()
  return (
    <main id="main" data-theme="paper" className="flex min-h-dvh flex-col gap-6 bg-bg px-5 py-7 text-text print:p-0">
      <div className="no-print flex items-center justify-between gap-3">
        <Link to="/kit" className="font-semibold underline">Back to the kit</Link>
        <button type="button" onClick={() => window.print()} className="h-11 rounded-2xl bg-text px-5 font-semibold text-white">Print</button>
      </div>
      {doc === 'card' ? <FridgeCard /> : <Script />}
    </main>
  )
}

function Script() {
  return (
    <article className="flex flex-col gap-5 leading-[1.5]">
      <header className="flex items-center gap-3"><Logomark size={36} /><h1 className="font-display text-3xl font-extrabold">Scam Night: host script</h1></header>
      <p>About 20 minutes for 8 items. You do not need to know the answers: the screen reveals them and explains the clue.</p>

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-xl font-bold">Before people arrive (10 minutes)</h2>
        <ul className="flex flex-col gap-1.5">
          <li>☐ Connect a laptop to the TV or projector and open <strong>ai-or-nah-pk0.pages.dev/host</strong>. Sign in with the email your kit is on.</li>
          <li>☐ Turn the volume up: some items are voice clips.</li>
          <li>☐ Check the room's Wi-Fi works on a phone, and write the Wi-Fi name and password on a board.</li>
          <li>☐ Choose a game and press <strong>Start the game</strong>. A 6-letter code appears. Leave it on screen.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-xl font-bold">Opening (2 minutes)</h2>
        <p className="rounded-xl bg-surface p-4">"Last year Americans reported losing sixteen billion dollars to scams. Most started with an ordinary text, call or photo. Tonight we'll look at eight real-looking examples and see how many we can catch. Take out your phone, go to the address on the screen, and type in the code."</p>
        <p>Wait until most people have joined (the screen counts them), then press <strong>Space</strong> or <strong>Start</strong>.</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-xl font-bold">For each item (about 2 minutes)</h2>
        <ol className="flex flex-col gap-1.5">
          <li><strong>1.</strong> Read the question aloud. For a voice clip, press play on the screen.</li>
          <li><strong>2.</strong> Ask: <em>"What made you decide?"</em> Take one or two answers.</li>
          <li><strong>3.</strong> When most phones have answered, press <strong>Space</strong> to reveal.</li>
          <li><strong>4.</strong> Read the clue and the "Do this" line aloud. Ask: <em>"Has anyone had one like this?"</em></li>
          <li><strong>5.</strong> Press <strong>Space</strong> for the next item.</li>
        </ol>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-xl font-bold">Closing (3 minutes)</h2>
        <p>The screen shows how the room did and three rules. Read the rules aloud:</p>
        <ol className="flex flex-col gap-1.5">
          <li><strong>1. Slow down.</strong> Scams rush you. A real bank or relative can wait ten minutes.</li>
          <li><strong>2. Call back on a number you already know.</strong> Never the number in the message.</li>
          <li><strong>3. Gift cards, wire transfers and crypto are a red flag.</strong> Real organisations do not ask for them.</li>
        </ol>
        <p>Hand out the fridge cards. Tell people they can keep practising at home, two minutes a day, at the same address.</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-xl font-bold">If someone says they have been scammed</h2>
        <ul className="flex flex-col gap-1.5">
          <li>· Be kind. Scams fool careful, clever people. Talk privately afterwards.</li>
          <li>· Call their bank straight away, using the number on the back of their card.</li>
          <li>· Report it at <strong>ReportFraud.ftc.gov</strong>. For older adults, the AARP Fraud Watch Helpline is 877-908-3360.</li>
        </ul>
      </section>
      <p className="text-sm text-muted">The game teaches common warning signs. It cannot spot every scam, and nobody catches them all.</p>
    </article>
  )
}

function FridgeCard() {
  return (
    <article className="mx-auto flex w-full max-w-[420px] flex-col gap-4 rounded-[24px] border-[3px] border-text p-6 leading-[1.45] print:break-inside-avoid">
      <header className="flex items-center gap-3"><Logomark size={32} /><h1 className="font-display text-2xl font-extrabold">Before you send money</h1></header>
      <ol className="flex flex-col gap-3 text-lg">
        <li><strong>1. Slow down.</strong> Scams rush you. A real bank or relative can wait ten minutes.</li>
        <li><strong>2. Hang up and call back</strong> on a number you already know. Never the number in the message.</li>
        <li><strong>3. Gift cards, wire transfers, crypto:</strong> a real organisation will not ask for them.</li>
        <li><strong>4. Agree a family code word</strong> for emergencies. A cloned voice will not know it.</li>
      </ol>
      <p className="border-t-2 border-text pt-3">Think you were scammed? Call your bank, then report it at <strong>ReportFraud.ftc.gov</strong>.</p>
      <p className="text-sm">Practise spotting fakes, two minutes a day: <strong>ai-or-nah-pk0.pages.dev</strong></p>
    </article>
  )
}
