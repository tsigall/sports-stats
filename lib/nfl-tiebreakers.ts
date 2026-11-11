import type { NflTeam } from './nfl-api'

/**
 * NFL playoff seeding from game results, following the league's published
 * tie-breaking procedures (division, then wild card; two-club and multi-club).
 * Pure and deterministic: the same teams and results always give the same seeds.
 *
 * Not available from the feeds, so not applied: net touchdowns and the coin toss.
 * A tie that reaches those steps is reported as `settled: false`.
 */
export type TiebreakTeam = Pick<NflTeam, 'id' | 'abbreviation' | 'conference' | 'division'>

/** One completed regular-season game. */
export interface TiebreakResult {
  homeId: string
  awayId: string
  homeScore: number
  awayScore: number
}

export type TiebreakRule =
  | 'division-order' | 'head-to-head' | 'head-to-head-sweep' | 'division-record' | 'common-games'
  | 'conference-record' | 'strength-of-victory' | 'strength-of-schedule'
  | 'conference-points-rank' | 'league-points-rank'
  | 'common-net-points' | 'conference-net-points' | 'net-points'

export interface TiebreakStep {
  rule: TiebreakRule
  label: string
  /** Clubs still tied when the step was applied. */
  clubs: string[]
  /** Clubs that stayed alive after the step. */
  kept: string[]
  /** Display value for each club at this step, such as "6–2" or ".611". */
  values: Record<string, string>
}

export interface Tiebreak {
  procedure: 'division' | 'wildcard'
  winner: string
  /** Every club in the original tie, winner included. */
  clubs: string[]
  steps: TiebreakStep[]
  /** False when the tie needs net touchdowns or a coin toss. */
  settled: boolean
}

export interface PlayoffStanding {
  teamId: string
  seed: number
  divisionRank: number
  wins: number
  losses: number
  ties: number
  /** Why this club holds its division place over clubs with the same record. */
  divisionTiebreak: Tiebreak | null
  /** Why this club holds its conference seed over clubs with the same record. */
  seedTiebreak: Tiebreak | null
}

export type PlayoffStandings = Record<'AFC' | 'NFC', PlayoffStanding[]>

interface Played { opponent: string; pointsFor: number; pointsAgainst: number }
interface Tally { wins: number; losses: number; ties: number; pointsFor: number; pointsAgainst: number }
/** A fraction compared by cross-multiplication, so equal percentages are exactly equal. */
interface Value { n: number; d: number }
interface Outcome { kept: string[]; values: Record<string, string> }
interface Rule { rule: TiebreakRule; label: string; apply: (clubs: string[]) => Outcome | null }

const compare = (a: Value, b: Value) => a.n * b.d - b.n * a.d
const games = (tally: Tally) => tally.wins + tally.losses + tally.ties
const percentage = (tally: Tally): Value => games(tally) ? { n: 2 * tally.wins + tally.ties, d: 2 * games(tally) } : { n: 0, d: 1 }
const recordText = (tally: Tally) => `${tally.wins}–${tally.losses}${tally.ties ? `–${tally.ties}` : ''}`
const percentageText = (value: Value) => (value.n / value.d).toFixed(3).replace(/^0/, '')
const signed = (value: number) => value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0'

export function computeNflPlayoffStandings(input: readonly TiebreakTeam[], results: readonly TiebreakResult[]): PlayoffStandings {
  // A fixed club order makes the output independent of the order of the input.
  const teams = [...input].sort((a, b) => a.abbreviation.localeCompare(b.abbreviation) || a.id.localeCompare(b.id))
  const byId = new Map(teams.map(team => [team.id, team]))
  if (byId.size !== teams.length) throw new Error('Duplicate NFL team')
  const played = new Map<string, Played[]>(teams.map(team => [team.id, []]))
  for (const game of results) {
    if (!byId.has(game.homeId) || !byId.has(game.awayId) || game.homeId === game.awayId
      || !Number.isInteger(game.homeScore) || !Number.isInteger(game.awayScore) || game.homeScore < 0 || game.awayScore < 0) {
      throw new Error('Invalid NFL result')
    }
    played.get(game.homeId)!.push({ opponent: game.awayId, pointsFor: game.homeScore, pointsAgainst: game.awayScore })
    played.get(game.awayId)!.push({ opponent: game.homeId, pointsFor: game.awayScore, pointsAgainst: game.homeScore })
  }

  const tally = (club: string, include: (opponent: string) => boolean = () => true): Tally => {
    const total: Tally = { wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0 }
    for (const game of played.get(club)!) {
      if (!include(game.opponent)) continue
      if (game.pointsFor > game.pointsAgainst) total.wins++
      else if (game.pointsFor < game.pointsAgainst) total.losses++
      else total.ties++
      total.pointsFor += game.pointsFor
      total.pointsAgainst += game.pointsAgainst
    }
    return total
  }
  const overall = new Map(teams.map(team => [team.id, tally(team.id)]))
  const team = (club: string) => byId.get(club)!

  /** Keep the clubs with the best score. Higher is better. */
  const best = (clubs: string[], score: (club: string) => Value, show: (club: string) => string): Outcome => {
    const scores = clubs.map(score)
    const top = scores.reduce((a, b) => compare(b, a) > 0 ? b : a)
    return {
      kept: clubs.filter((_, index) => compare(scores[index], top) === 0),
      values: Object.fromEntries(clubs.map(club => [club, show(club)])),
    }
  }
  /** Won-lost-tied percentage in a subset of games. Skipped when no tied club has played such a game. */
  const recordRule = (rule: TiebreakRule, label: string, include: (club: string, clubs: string[]) => (opponent: string) => boolean): Rule => ({
    rule, label, apply: clubs => {
      const tallies = new Map(clubs.map(club => [club, tally(club, include(club, clubs))]))
      if (clubs.every(club => games(tallies.get(club)!) === 0)) return null
      return best(clubs, club => percentage(tallies.get(club)!), club => recordText(tallies.get(club)!))
    },
  })
  const netRule = (rule: TiebreakRule, label: string, include: (club: string, clubs: string[]) => ((opponent: string) => boolean) | null): Rule => ({
    rule, label, apply: clubs => {
      const net = new Map<string, number>()
      for (const club of clubs) {
        const filter = include(club, clubs)
        if (!filter) return null
        const total = tally(club, filter)
        net.set(club, total.pointsFor - total.pointsAgainst)
      }
      return best(clubs, club => ({ n: net.get(club)!, d: 1 }), club => signed(net.get(club)!))
    },
  })
  /** Opponents that every tied club has played. A tied club is never one of them. */
  const commonOpponents = (clubs: string[]): Set<string> => {
    const sets = clubs.map(club => new Set(played.get(club)!.map(game => game.opponent)))
    return new Set([...sets[0]].filter(opponent => sets.every(set => set.has(opponent))))
  }
  const commonGames = (minimum: number): Rule => ({
    rule: 'common-games', label: 'common games', apply: clubs => {
      const opponents = commonOpponents(clubs)
      const tallies = new Map(clubs.map(club => [club, tally(club, opponent => opponents.has(opponent))]))
      if (clubs.some(club => games(tallies.get(club)!) < minimum)) return null
      return best(clubs, club => percentage(tallies.get(club)!), club => recordText(tallies.get(club)!))
    },
  })
  /** Combined record of the opponents a club beat (victory) or played (schedule). */
  const strength = (rule: TiebreakRule, label: string, victoriesOnly: boolean): Rule => ({
    rule, label, apply: clubs => {
      const value = (club: string): Value => {
        const total: Tally = { wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0 }
        for (const game of played.get(club)!) {
          if (victoriesOnly && game.pointsFor <= game.pointsAgainst) continue
          const opponent = overall.get(game.opponent)!
          total.wins += opponent.wins; total.losses += opponent.losses; total.ties += opponent.ties
        }
        return percentage(total)
      }
      return best(clubs, value, club => percentageText(value(club)))
    },
  })
  /** Rank in points scored plus rank in points allowed within a pool. The lowest sum wins. */
  const pointsRank = (rule: TiebreakRule, label: string, pool: (club: string) => string[]): Rule => ({
    rule, label, apply: clubs => {
      const sum = (club: string) => {
        const mine = overall.get(club)!
        const others = pool(club).map(other => overall.get(other)!)
        return 2 + others.filter(other => other.pointsFor > mine.pointsFor).length
          + others.filter(other => other.pointsAgainst < mine.pointsAgainst).length
      }
      return best(clubs, club => ({ n: -sum(club), d: 1 }), club => `rank sum ${sum(club)}`)
    },
  })
  /** Wild card, three or more clubs: one club beat each of the others, or one club lost to each of the others. */
  const sweep: Rule = {
    rule: 'head-to-head-sweep', label: 'head-to-head sweep', apply: clubs => {
      const against = (club: string, wanted: 'wins' | 'losses') => clubs.every(other => {
        if (other === club) return true
        const meetings = tally(club, opponent => opponent === other)
        return games(meetings) > 0 && meetings[wanted] === games(meetings)
      })
      const values = Object.fromEntries(clubs.map(club => [club, recordText(tally(club, opponent => clubs.includes(opponent)))]))
      const winner = clubs.find(club => against(club, 'wins'))
      if (winner) return { kept: [winner], values }
      const loser = clubs.find(club => against(club, 'losses'))
      return loser ? { kept: clubs.filter(club => club !== loser), values } : null
    },
  }

  const amongTied = (_club: string, clubs: string[]) => (opponent: string) => clubs.includes(opponent)
  const inDivision = (club: string) => (opponent: string) => team(opponent).division === team(club).division
  const inConference = (club: string) => (opponent: string) => team(opponent).conference === team(club).conference
  const conferencePool = (club: string) => teams.filter(other => other.conference === team(club).conference).map(other => other.id)
  const leaguePool = () => teams.map(other => other.id)
  const headToHead = recordRule('head-to-head', 'head-to-head', amongTied)
  const conferenceRecord = recordRule('conference-record', 'conference record', inConference)
  // The order of each list is the order of the official procedure. A later criterion is one more entry.
  const shared: Rule[] = [
    strength('strength-of-victory', 'strength of victory', true),
    strength('strength-of-schedule', 'strength of schedule', false),
    pointsRank('conference-points-rank', 'points rank in conference', conferencePool),
    pointsRank('league-points-rank', 'points rank in league', leaguePool),
  ]
  const allGamesNet = netRule('net-points', 'net points', () => () => true)
  const divisionRules: Rule[] = [
    headToHead,
    recordRule('division-record', 'division record', inDivision),
    commonGames(1),
    conferenceRecord,
    ...shared,
    netRule('common-net-points', 'net points in common games', (_club, clubs) => {
      const opponents = commonOpponents(clubs)
      return opponents.size ? opponent => opponents.has(opponent) : null
    }),
    allGamesNet,
  ]
  const wildCardRules = (clubs: number): Rule[] => [
    clubs === 2 ? headToHead : sweep,
    conferenceRecord,
    commonGames(4),
    ...shared,
    netRule('conference-net-points', 'net points in conference games', inConference),
    allGamesNet,
  ]

  /**
   * Find the one club that wins a tie. After each step that removes a club, the
   * procedure starts again at step 1 with the clubs that are left.
   */
  const breakTie = (tied: string[], procedure: Tiebreak['procedure'], divisionRank: Map<string, number>): Tiebreak => {
    let clubs = [...tied]
    const steps: TiebreakStep[] = []
    while (clubs.length > 1) {
      if (procedure === 'wildcard') {
        // Wild card step 1: only the highest-ranked club of each division stays.
        const kept = clubs.filter(club => !clubs.some(other => team(other).division === team(club).division
          && divisionRank.get(other)! < divisionRank.get(club)!))
        if (kept.length < clubs.length) {
          steps.push({ rule: 'division-order', label: 'division order', clubs, kept, values: Object.fromEntries(clubs.map(club => [club, `${divisionRank.get(club)! + 1} in division`])) })
          clubs = kept
          continue
        }
      }
      let narrowed = false
      for (const rule of procedure === 'division' ? divisionRules : wildCardRules(clubs.length)) {
        const outcome = rule.apply(clubs)
        if (!outcome || outcome.kept.length === 0 || outcome.kept.length === clubs.length) continue
        steps.push({ rule: rule.rule, label: rule.label, clubs, kept: outcome.kept, values: outcome.values })
        clubs = outcome.kept
        narrowed = true
        break
      }
      if (!narrowed) break
    }
    // Net touchdowns and the coin toss are not available. Clubs are in abbreviation order, so the first is a stable pick.
    return { procedure, winner: clubs[0], clubs: [...tied], steps, settled: clubs.length === 1 }
  }

  /** Order clubs: best record first, and one tiebreaker winner at a time among equal records. */
  const order = (clubs: string[], procedure: Tiebreak['procedure'], divisionRank: Map<string, number>) => {
    const remaining = [...clubs]
    const ordered: { club: string; tiebreak: Tiebreak | null }[] = []
    while (remaining.length) {
      const top = remaining.map(club => percentage(overall.get(club)!)).reduce((a, b) => compare(b, a) > 0 ? b : a)
      const tied = remaining.filter(club => compare(percentage(overall.get(club)!), top) === 0)
      const tiebreak = tied.length > 1 ? breakTie(tied, procedure, divisionRank) : null
      const club = tiebreak ? tiebreak.winner : tied[0]
      ordered.push({ club, tiebreak })
      remaining.splice(remaining.indexOf(club), 1)
    }
    return ordered
  }

  const standings = {} as PlayoffStandings
  for (const conference of ['AFC', 'NFC'] as const) {
    const members = teams.filter(member => member.conference === conference)
    const divisions = [...new Set(members.map(member => member.division))]
    if (members.length !== 16 || divisions.length !== 4 || divisions.some(division => !division
      || members.filter(member => member.division === division).length !== 4)) throw new Error(`${conference} divisions are incomplete`)
    const divisionRank = new Map<string, number>()
    const divisionTiebreak = new Map<string, Tiebreak | null>()
    for (const division of divisions) {
      order(members.filter(member => member.division === division).map(member => member.id), 'division', divisionRank)
        .forEach((row, index) => { divisionRank.set(row.club, index); divisionTiebreak.set(row.club, row.tiebreak) })
    }
    const leaders = members.filter(member => divisionRank.get(member.id) === 0).map(member => member.id)
    const others = members.filter(member => divisionRank.get(member.id) !== 0).map(member => member.id)
    standings[conference] = [...order(leaders, 'wildcard', divisionRank), ...order(others, 'wildcard', divisionRank)].map((row, index) => {
      const record = overall.get(row.club)!
      return {
        teamId: row.club, seed: index + 1, divisionRank: divisionRank.get(row.club)! + 1,
        wins: record.wins, losses: record.losses, ties: record.ties,
        divisionTiebreak: divisionTiebreak.get(row.club) ?? null, seedTiebreak: row.tiebreak,
      }
    })
  }
  return standings
}

/**
 * Seeds for a page. Null when the results cannot be scored or do not give the
 * same records as the standings feed (for example, one feed is a game behind).
 */
export function seedNflPlayoffs(teams: readonly NflTeam[], results: readonly TiebreakResult[]): PlayoffStandings | null {
  try {
    const standings = computeNflPlayoffStandings(teams, results)
    const rows = new Map([...standings.AFC, ...standings.NFC].map(row => [row.teamId, row]))
    return teams.length === 32 && teams.every(team => {
      const row = rows.get(team.id)
      return row && row.wins === team.wins && row.losses === team.losses && row.ties === team.ties
    }) ? standings : null
  } catch {
    return null
  }
}

/** One plain sentence for a tiebreak, for example "BUF wins tiebreaker over MIA — conference record (6–2 vs 5–3)". */
export function describeTiebreak(tiebreak: Tiebreak, name: (teamId: string) => string): string {
  const list = (clubs: string[]) => clubs.map(name).join(', ')
  const others = tiebreak.clubs.filter(club => club !== tiebreak.winner)
  const size = tiebreak.clubs.length
  const head = `${name(tiebreak.winner)} ${tiebreak.settled ? 'wins' : 'listed first in'} ${size === 2 ? 'tiebreaker' : `${size}-team tiebreaker`} ${tiebreak.settled ? 'over' : 'with'} ${list(others)}`
  const phrases = tiebreak.steps.map((step, index) => {
    const out = step.clubs.filter(club => !step.kept.includes(club))
    const last = tiebreak.settled && index === tiebreak.steps.length - 1
    if (last && tiebreak.steps.length === 1) {
      const values = size === 2
        ? `${step.values[tiebreak.winner]} vs ${step.values[others[0]]}`
        : `${step.values[tiebreak.winner]}; ${others.map(club => `${name(club)} ${step.values[club]}`).join(', ')}`
      return step.rule === 'division-order' ? step.label : `${step.label} (${values})`
    }
    if (last) return `${step.label} over ${list(out)} (${step.values[tiebreak.winner]} vs ${out.map(club => step.values[club]).join(', ')})`
    return step.rule === 'division-order' ? `${list(out)} out on ${step.label}` : `${list(out)} out on ${step.label} (${out.map(club => step.values[club]).join(', ')})`
  })
  if (!tiebreak.settled) phrases.push('not settled by available data (net touchdowns, then coin toss)')
  return `${head} — ${phrases.join(', then ')}`
}
