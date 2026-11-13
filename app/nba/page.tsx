import NbaRankings, { type NbaRankingRow, type NbaRankKey } from '@/components/NbaRankings'
import { nbaDataThrough, nbaRanks, nbaRatedTeams, nbaSnapshot, nbaTeamHref } from '@/lib/nba-data'

export const metadata = { title: 'NBA Ratings' }

const rankKeys: NbaRankKey[] = ['wins', 'adjEM', 'adjO', 'adjD', 'adjT', 'luck', 'sos', 'oppO', 'oppD']

export default function NbaPage() {
  const ranks = Object.fromEntries(rankKeys.map(key => [key, nbaRanks(key)])) as Record<NbaRankKey, Map<string, number | null>>
  const teams: NbaRankingRow[] = nbaRatedTeams.map(t => ({
    id: t.id, name: t.name, abbr: t.abbr, href: nbaTeamHref(t), conference: t.conference,
    primary: t.primary, secondary: t.secondary, wins: t.wins, losses: t.losses,
    adjEM: t.adjEM, adjO: t.adjO, adjD: t.adjD, adjT: t.adjT, luck: t.luck, sos: t.sos, oppO: t.oppO, oppD: t.oppD,
    ranks: Object.fromEntries(rankKeys.map(key => [key, ranks[key].get(t.id) ?? null])) as Record<NbaRankKey, number | null>,
  }))
  return <div className="nfl-page">
    <NbaRankings teams={teams} title={`${nbaSnapshot.seasonLabel} NBA Ratings`} dataThrough={nbaDataThrough()} />
    <section className="nfl-method"><h2>Reading the numbers</h2>
      <p><strong>AdjEM</strong> is AdjO minus AdjD: points per 100 possessions against an average team. <strong>AdjO</strong> and <strong>AdjD</strong> are points scored and allowed per 100 possessions, adjusted for opponent and home court; lower AdjD is better. <strong>AdjT</strong> is possessions per 48 minutes against an average-tempo opponent. This is KenPom&apos;s method applied to the NBA.</p>
      <p><strong>Luck</strong> is actual win% minus the win% expected from points scored and allowed. <strong>SOS</strong> is the average AdjEM of opponents played; OppO and OppD are their average AdjO and AdjD.</p>
      <p>Regular season, including NBA Cup group and knockout games except the final. There is no preseason prior, so early-season ratings are noisy. All games are weighted equally. Missing data appears as —.</p>
      <p>Box scores: <a href="https://www.espn.com/nba/">ESPN</a>.</p>
    </section>
  </div>
}
