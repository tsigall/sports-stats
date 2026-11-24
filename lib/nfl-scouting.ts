import snapshot from '../data/nfl-scouting.json'
import { getNflRanks } from './nfl-rankings'

/** Team profiles from scripts/update_nfl_epa.py. Pass, rush and total EPA are opponent-adjusted; other rates are not. */
export interface NflScoutingSide {
  epa: number | null
  passEpa: number | null
  rushEpa: number | null
  success: number | null
  explosive: number | null
  passSuccess: number | null
  rushSuccess: number | null
  anya: number | null
  sackRate: number | null
  intRate: number | null
  rushYards: number | null
  thirdDown: number | null
  pointsPerDrive: number | null
  redZoneTd: number | null
  turnoverRate: number | null
  playsPerGame: number | null
  dropbackRate: number | null
  adot: number | null
  noHuddle: number | null
  /** Average Adj Off (offense side) or Adj Def (defense side) of the opponents played. */
  opponents: number | null
}
export interface NflScoutingTeam { team: string; offense: NflScoutingSide; defense: NflScoutingSide; sos: number | null }
export interface NflScoutingSnapshot {
  season: number
  lastGameDate: string
  average: Partial<Record<keyof NflScoutingSide, number | null>>
  teams: NflScoutingTeam[]
}

export const nflScoutingSnapshot: NflScoutingSnapshot = snapshot

type Format = 'epa' | 'percent' | 'one' | 'two'
interface Stat {
  key: keyof NflScoutingSide
  label: string
  title: string
  format: Format
  /** Which direction is good for the offense; null is a style stat with no good direction. */
  offense: 'high' | 'low' | null
}
export const scoutingSections: { title: string | null; stats: Stat[] }[] = [
  { title: null, stats: [
    { key: 'epa', label: 'Adj EPA/Play', title: 'EPA per play adjusted for opponent strength', format: 'epa', offense: 'high' },
    { key: 'success', label: 'Success Rate', title: 'Share of plays with positive EPA', format: 'percent', offense: 'high' },
    { key: 'pointsPerDrive', label: 'Points/Drive', title: 'Offensive touchdowns, conversions and field goals per drive', format: 'two', offense: 'high' },
    { key: 'playsPerGame', label: 'Plays/Game', title: 'Eligible pass and run plays per game', format: 'one', offense: null },
  ] },
  { title: 'Passing', stats: [
    { key: 'passEpa', label: 'Adj EPA/Pass', title: 'EPA per pass play (sacks and scrambles included) adjusted for opponent strength', format: 'epa', offense: 'high' },
    { key: 'passSuccess', label: 'Success Rate', title: 'Share of pass plays with positive EPA', format: 'percent', offense: 'high' },
    { key: 'anya', label: 'ANY/A', title: 'Adjusted net yards per attempt: (yards + 20 TD − 45 INT − sack yards) / (attempts + sacks)', format: 'two', offense: 'high' },
    { key: 'sackRate', label: 'Sack%', title: 'Sacks per dropback', format: 'percent', offense: 'low' },
    { key: 'intRate', label: 'INT%', title: 'Interceptions per attempt', format: 'percent', offense: 'low' },
  ] },
  { title: 'Rushing', stats: [
    { key: 'rushEpa', label: 'Adj EPA/Rush', title: 'EPA per designed run adjusted for opponent strength', format: 'epa', offense: 'high' },
    { key: 'rushSuccess', label: 'Success Rate', title: 'Share of designed runs with positive EPA', format: 'percent', offense: 'high' },
    { key: 'rushYards', label: 'Yards/Rush', title: 'Yards per designed run; no scrambles or kneels', format: 'two', offense: 'high' },
  ] },
  { title: 'Situational', stats: [
    { key: 'thirdDown', label: '3rd Down%', title: 'Third downs converted', format: 'percent', offense: 'high' },
    { key: 'redZoneTd', label: 'Red Zone TD%', title: 'Touchdowns per drive with a snap inside the 20', format: 'percent', offense: 'high' },
    { key: 'explosive', label: 'Explosive%', title: 'Plays that gain 20+ yards passing or 10+ yards rushing', format: 'percent', offense: 'high' },
    { key: 'turnoverRate', label: 'TO/Drive', title: 'Drives that end with an interception or lost fumble', format: 'percent', offense: 'low' },
  ] },
  { title: 'Style', stats: [
    { key: 'dropbackRate', label: 'Pass Rate', title: 'Pass plays (sacks and scrambles included) per play', format: 'percent', offense: null },
    { key: 'adot', label: 'aDOT', title: 'Average depth of target: air yards per attempt', format: 'one', offense: null },
    { key: 'noHuddle', label: 'No-Huddle%', title: 'Plays without a huddle', format: 'percent', offense: null },
  ] },
]

export function formatScouting(value: number | null | undefined, format: Format): string {
  if (value == null) return '—'
  if (format === 'percent') return (value * 100).toFixed(1)
  if (format === 'one') return value.toFixed(1)
  if (format === 'two') return value.toFixed(2)
  const text = value.toFixed(3)
  return Number(text) === 0 ? '0.000' : `${value > 0 ? '+' : ''}${text}`
}

export interface ScoutingCell { text: string; rank: number | null; /** −1 (worst) to 1 (best); null for style stats. */ heat: number | null }
export interface ScoutingRow { key: string; label: string; title: string; offense: ScoutingCell; defense: ScoutingCell; average: string }
export interface ScoutingReport {
  sections: { title: string | null; rows: ScoutingRow[] }[]
  /** Strength of schedule so far; rank 1 is the hardest. */
  components: { offense: ScoutingCell; defense: ScoutingCell; average: string }
  sos: ScoutingCell
}

/** The team's report with league ranks; null when the snapshot is for another season. */
export function nflScoutingReport(abbreviation: string, season: number, data: NflScoutingSnapshot = nflScoutingSnapshot): ScoutingReport | null {
  const code = ({ LAR: 'LA', WSH: 'WAS' } as Record<string, string>)[abbreviation] ?? abbreviation
  const team = data.teams.find(row => row.team === code)
  if (data.season !== season || !team) return null
  const cell = (get: (row: NflScoutingTeam) => number | null, format: Format, lowIsFirst: boolean, graded: boolean): ScoutingCell => {
    const rows = data.teams.map(row => ({ id: row.team, name: row.team, value: get(row) }))
    const rank = getNflRanks(rows, 'value', lowIsFirst).get(code) ?? null
    const count = rows.filter(row => row.value !== null).length
    return { text: formatScouting(get(team), format), rank, heat: graded && rank !== null && count > 1 ? 1 - 2 * (rank - 1) / (count - 1) : null }
  }
  return {
    sections: scoutingSections.map(({ title, stats }) => ({
      title,
      rows: stats.map(({ key, label, title, format, offense }) => ({
        key, label, title,
        // Style stats rank high to low on both sides. Other ranks put the best team first.
        offense: cell(row => row.offense[key], format, offense === 'low', offense !== null),
        defense: cell(row => row.defense[key], format, offense === 'high', offense !== null),
        average: formatScouting(data.average[key], format),
      })),
    })),
    components: {
      offense: cell(row => row.offense.opponents, 'epa', false, false),
      defense: cell(row => row.defense.opponents, 'epa', true, false),
      average: formatScouting(data.average.epa, 'epa'),
    },
    sos: cell(row => row.sos, 'epa', false, false),
  }
}
