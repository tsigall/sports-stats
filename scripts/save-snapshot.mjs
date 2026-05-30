// Fetches current MLB team rankings and writes them to data/rank-snapshot.json.
// Run weekly via GitHub Actions (.github/workflows/update-snapshot.yml).
import { writeFileSync, mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const BASE_URL = 'https://statsapi.mlb.com/api/v1'
const SEASON = '2026'

// All 30 unique MLB team IDs
const TEAM_IDS = [
  108, 109, 110, 111, 112, 113, 114, 115, 116, 117,
  118, 119, 120, 121, 133, 134, 135, 136, 137, 138,
  139, 140, 141, 142, 143, 144, 145, 146, 147, 158,
]

// Mirrors lib/constants.ts
const PARK_FACTORS = {
  COL: 115, CIN: 109, TEX: 107, BOS: 106, PHI: 105, BAL: 105, ATL: 104,
  MIL: 104, NYY: 103, ARI: 103, MIA: 103, SEA: 103, MIN: 102, HOU: 101,
  KC: 101, LAA: 100, NYM: 100, CHC: 100, TOR: 100, CLE: 99, DET: 99,
  OAK: 99, PIT: 99, STL: 98, TB: 98, WSH: 97, CWS: 97, SF: 96, LAD: 96, SDP: 95,
}
function parkFactor(abbrev) {
  return (PARK_FACTORS[abbrev] ?? 100) / 100
}

// A team plays ~half its games at home, so the season-long park effect is the
// average of its home park and a neutral road environment. Mirrors lib/metrics.ts.
function effectiveParkFactor(abbrev) {
  return (1 + parkFactor(abbrev)) / 2
}

// Adjusted Run Margin per game — the headline ranking metric (mirrors lib/metrics.ts):
// park-adjusted runs scored per game minus park-adjusted runs allowed per game.
function adjRunMargin(batting, pitching, abbrev) {
  const pf = effectiveParkFactor(abbrev)
  const rsPerG = (batting.gamesPlayed ?? 0) > 0 ? batting.runs / batting.gamesPlayed : 0
  const raPerG = (pitching.gamesPlayed ?? 0) > 0 ? pitching.runs / pitching.gamesPlayed : 0
  return rsPerG / pf - raPerG / pf
}

async function fetchTeam(id) {
  const [battingRes, teamRes, pitchingRes] = await Promise.all([
    fetch(`${BASE_URL}/teams/${id}/stats?stats=season&season=${SEASON}&group=hitting`),
    fetch(`${BASE_URL}/teams/${id}`),
    fetch(`${BASE_URL}/teams/${id}/stats?stats=season&season=${SEASON}&group=pitching`),
  ])
  const [battingData, teamData, pitchingData] = await Promise.all([
    battingRes.json(), teamRes.json(), pitchingRes.json(),
  ])

  const rawAbbrev = teamData.teams?.[0]?.abbreviation ?? ''
  const abbrev = rawAbbrev === 'SD' ? 'SDP' : rawAbbrev
  const batting = battingData?.stats?.[0]?.splits?.[0]?.stat
  const pitching = pitchingData?.stats?.[0]?.splits?.[0]?.stat

  if (!batting || !pitching || !(batting.gamesPlayed > 0)) return null

  const net = adjRunMargin(batting, pitching, abbrev)
  return { teamId: id, net }
}

async function main() {
  console.log(`Fetching rankings for ${TEAM_IDS.length} teams...`)
  const results = await Promise.all(TEAM_IDS.map(fetchTeam))
  const valid = results.filter(Boolean).sort((a, b) => b.net - a.net)

  const snapshot = {
    savedAt: new Date().toISOString(),
    rankings: valid.map((t, i) => ({ teamId: t.teamId, rank: i + 1 })),
  }

  const outputPath = join(__dirname, '..', 'data', 'rank-snapshot.json')
  mkdirSync(join(__dirname, '..', 'data'), { recursive: true })
  writeFileSync(outputPath, JSON.stringify(snapshot, null, 2) + '\n')
  console.log(`Saved ${snapshot.rankings.length} teams → data/rank-snapshot.json (${snapshot.savedAt})`)
}

main().catch(err => { console.error(err); process.exit(1) })
