import { fetchLeagueBatters, fetchLeaguePitchers, CANONICAL_TEAM_ABBREV } from '@/lib/mlb-api'
import LeaderboardTabs from '@/components/LeaderboardTabs'

export const metadata = { title: 'Leaderboards' }

export default async function LeaderboardsPage() {
  const [batters, pitchers] = await Promise.all([
    fetchLeagueBatters(),
    fetchLeaguePitchers(),
  ])

  return (
    <main className="site-main">
      <div className="page-heading-row">
        <h1 className="page-heading">Leaderboards</h1>
        <span className="page-heading-hint">Top 50 by selected stat · 100+ PA · 20+ IP</span>
      </div>
      <LeaderboardTabs
        batters={batters}
        pitchers={pitchers}
        teamAbbrevs={CANONICAL_TEAM_ABBREV}
      />
    </main>
  )
}
