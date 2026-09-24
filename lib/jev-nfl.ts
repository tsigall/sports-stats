import { parseJevNoul, type PredictionInput } from './nfl-predictions'

const DEFAULT_MODEL = 'jev-latest'

export async function predictHomeWin(input: PredictionInput): Promise<{ homeWinProbability: number; modelVersion: string }> {
  const key = process.env.TYPESAFE_API_KEY
  if (!key) throw new Error('TYPESAFE_API_KEY is not configured')
  const response = await fetch('https://api.typesafe.ai/v1/systemone', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.TYPESAFE_MODEL || DEFAULT_MODEL,
      state: {
        matchup: input,
        metricDefinitions: {
          epa: 'Expected points added per play; higher offensive and net EPA are better; lower defensive EPA is better.',
          successRate: 'Share of plays that meet the success threshold; higher offense and lower defense are better.',
          unavailable: 'null means the metric is unavailable, not zero.',
        },
      },
      questions: {
        home_win: {
          type: 'noul',
          instructions: 'Based only on the supplied pregame data, will the home team win this NFL game? Return the probability of yes.',
          criteria: { true: 'The home team wins', false: 'The away team wins' },
        },
      },
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) throw new Error(`Jev returned ${response.status}`)
  const parsed = parseJevNoul(await response.json())
  if (!parsed) throw new Error('Jev returned an invalid home-win Noul')
  return parsed
}
