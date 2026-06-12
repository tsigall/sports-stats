// Shared division constants + playoff-status logic for the divisions pages.
// Previously duplicated verbatim in app/divisions/page.tsx and
// app/divisions/[division]/page.tsx.

export const DIVISION_LABELS: Record<string, string> = {
  'American League East':    'AL East',
  'American League Central': 'AL Central',
  'American League West':    'AL West',
  'National League East':    'NL East',
  'National League Central': 'NL Central',
  'National League West':    'NL West',
}

export const DIVISION_SLUGS: Record<string, string> = {
  'AL East':    'al-east',
  'AL Central': 'al-central',
  'AL West':    'al-west',
  'NL East':    'nl-east',
  'NL Central': 'nl-central',
  'NL West':    'nl-west',
}

export const SLUG_TO_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(DIVISION_SLUGS).map(([label, slug]) => [slug, label])
)

export const AL_DIVS = ['AL East', 'AL Central', 'AL West']
export const NL_DIVS = ['NL East', 'NL Central', 'NL West']
export const DIVISION_ORDER = [...AL_DIVS, ...NL_DIVS]

export type PlayoffStatus = 'div' | 'wc' | null

// Naive fallback: division winners = best record per division, wild cards =
// next 3 best records per league. Used only when the standings API race
// fields (divisionLeader / wildCardRank) are missing.
export function computePlayoffStatus<T extends { teamId: number; wins: number; losses: number }>(
  divisionMap: Record<string, T[]>
): Map<number, PlayoffStatus> {
  const result = new Map<number, PlayoffStatus>()
  for (const leagueDivs of [AL_DIVS, NL_DIVS]) {
    const divWinnerIds = new Set<number>()
    for (const div of leagueDivs) {
      const top = (divisionMap[div] ?? [])[0]
      if (top) { divWinnerIds.add(top.teamId); result.set(top.teamId, 'div') }
    }
    const remaining = leagueDivs
      .flatMap(d => divisionMap[d] ?? [])
      .filter(t => !divWinnerIds.has(t.teamId))
      .sort((a, b) => b.wins - a.wins || a.losses - b.losses)
    remaining.slice(0, 3).forEach(t => result.set(t.teamId, 'wc'))
  }
  return result
}

// Wild-card order for one league: division leaders excluded, holders/chasers
// ordered by the API's wildCardRank, falling back to record when absent.
export function wildCardOrder<
  T extends { teamId: number; wins: number; losses: number; divisionLeader?: boolean; wildCardRank?: number }
>(leagueTeams: T[], status: Map<number, PlayoffStatus>): T[] {
  return leagueTeams
    .filter(t => (t.divisionLeader !== undefined ? !t.divisionLeader : status.get(t.teamId) !== 'div'))
    .sort((a, b) =>
      (a.wildCardRank ?? 99) - (b.wildCardRank ?? 99) || b.wins - a.wins || a.losses - b.losses
    )
}

// Preferred: derive playoff status from the API's own race fields
// (divisionLeader, wildCardRank). Falls back to computePlayoffStatus when the
// fields are absent from the response.
export function resolvePlayoffStatus<
  T extends { teamId: number; wins: number; losses: number; divisionLeader?: boolean; wildCardRank?: number }
>(divisionMap: Record<string, T[]>): Map<number, PlayoffStatus> {
  const all = Object.values(divisionMap).flat()
  if (!all.some(t => t.divisionLeader !== undefined)) return computePlayoffStatus(divisionMap)
  const result = new Map<number, PlayoffStatus>()
  for (const t of all) {
    if (t.divisionLeader) result.set(t.teamId, 'div')
    else if (t.wildCardRank !== undefined && t.wildCardRank <= 3) result.set(t.teamId, 'wc')
  }
  return result
}
