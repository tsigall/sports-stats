import { fetchLeagueBatters, fetchLeaguePitchers, CANONICAL_TEAM_ABBREV } from '@/lib/mlb-api'
import LeaderboardTabs from '@/components/LeaderboardTabs'

export const metadata = { title: 'Leaderboards' }

export default async function LeaderboardsPage() {
  const [batters, pitchers] = await Promise.all([
    fetchLeagueBatters(),
    fetchLeaguePitchers(),
  ])

  return <div className="nfl-page">
    <LeaderboardTabs batters={batters} pitchers={pitchers} teamAbbrevs={CANONICAL_TEAM_ABBREV} />
    <p className="nfl-method">Top 50 by the selected stat. Ranks cover batters with 100+ PA or pitchers with 20+ IP, and equal values share a rank. WAR, wOBA and FIP are computed on this site; batter WAR is offense only.</p>
  </div>
}
