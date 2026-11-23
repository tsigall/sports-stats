type RankedTeam = { id: string; name: string }

/** League-wide competition ranks: equal values share a rank; missing values are unranked. */
export function getNflRanks<T extends RankedTeam>(
  teams: readonly T[],
  metric: keyof T = 'adjNet' as keyof T,
  lowerIsBetter = false,
): Map<string, number | null> {
  const ranked = [...teams]
    .filter(team => typeof team[metric] === 'number' && Number.isFinite(team[metric] as number))
    .sort((a, b) => {
      const av = a[metric] as number
      const bv = b[metric] as number
      return (lowerIsBetter ? av - bv : bv - av) || a.name.localeCompare(b.name)
    })
  const ranks = new Map<string, number | null>(teams.map(team => [team.id, null]))
  let rank = 0
  ranked.forEach((team, index) => {
    if (index === 0 || team[metric] !== ranked[index - 1][metric]) rank = index + 1
    ranks.set(team.id, rank)
  })
  return ranks
}
