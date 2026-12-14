import type { ReactNode } from 'react'
import { Logomark, RankBadge, RANKS, Wordmark } from '../components/brand'
import { AnswerButtons, CrowdBar, ProgressDots, ResultGrid } from '../components/game'
import { Card, Pill, Screen, TabBar } from '../components/layout'

const log = (a: string) => console.log('answer:', a)

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="caps">{title}</h2>
      {children}
    </section>
  )
}

// Sample values below are for previewing components only, never shown to players.
export default function DevComponents() {
  return (
    <>
      <Screen>
        <h1 className="font-display text-[2.125rem] leading-none font-extrabold tracking-[-1px]">Components</h1>

        <Section title="Brand">
          <div className="flex items-center gap-4">
            <Logomark size={40} />
            <span className="text-text"><Logomark size={40} mono /></span>
            <Wordmark />
          </div>
        </Section>

        <Section title="Answer buttons">
          <AnswerButtons variant="ai-nah" onAnswer={log} />
          <AnswerButtons variant="scam-legit" onAnswer={log} />
        </Section>

        <Section title="Progress">
          <ProgressDots total={3} current={1} />
          <ProgressDots total={10} current={3} stretch />
        </Section>

        <Section title="Pills and cards">
          <div className="flex flex-wrap gap-2">
            <Pill className="bg-bg px-3 py-1.5 text-xs tracking-[1px] uppercase">Photo</Pill>
            <Pill className="bg-surface-2 px-3 py-2 text-xs">4 photo</Pill>
            <Pill className="bg-ai px-3 py-2 text-bg">Learned tell</Pill>
            <Pill className="border border-dashed border-line px-3 py-2 text-muted">Unlearned tell</Pill>
          </div>
          <Card hero className="p-5">Hero card, radius 28</Card>
          <Card className="p-4">Card, radius 20</Card>
        </Section>

        <Section title="Crowd bar">
          <CrowdBar leftLabel="Said Nah" rightLabel="Said AI" leftPct={62} />
        </Section>

        <Section title="Result grids">
          <ResultGrid results={[true, true, true, false, true, true, true, true, false, true]} />
          <ResultGrid results={[false, true, true]} labels={['Photo', 'Voice', 'Text']} tile={56} />
        </Section>

        <Section title="Rank badges">
          <div className="flex flex-wrap gap-3">
            {RANKS.map((r) => <RankBadge key={r} rank={r} />)}
          </div>
        </Section>

        <Section title="Tab bar">
          <TabBar />
        </Section>
      </Screen>

      <Screen theme="paper">
        <h2 className="caps">Paper theme (parents mode)</h2>
        <span className="text-text"><Logomark size={40} mono /></span>
        <AnswerButtons variant="parents" onAnswer={log} />
      </Screen>

      <Screen theme="hard">
        <h2 className="caps">Hard theme (vault bot)</h2>
        <Pill className="w-fit bg-accent px-3 py-1.5 font-display font-extrabold tracking-[0.5px] text-on-accent">HARD MODE</Pill>
      </Screen>
    </>
  )
}
