type RankedTeam = { id: string; name: string; net: number | null }

/** League-wide competition ranks: equal net EPA shares a rank; missing EPA is unranked. */
export function getNflRanks(teams: readonly RankedTeam[]): Map<string, number | null> {
  const ranked = [...teams].filter(team => team.net !== null && Number.isFinite(team.net))
    .sort((a, b) => b.net! - a.net! || a.name.localeCompare(b.name))
  const ranks = new Map<string, number | null>(teams.map(team => [team.id, null]))
  let rank = 0
  ranked.forEach((team, index) => {
    if (index === 0 || team.net !== ranked[index - 1].net) rank = index + 1
    ranks.set(team.id, rank)
  })
  return ranks
}
