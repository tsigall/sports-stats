// Skeleton mirroring the matchup page layout: hero (heading, meta, verdict),
// head-to-head block, starters block, What-to-Watch box, and two lineup blocks.
export default function MatchupLoading() {
  return (
    <div>
      {/* Hero */}
      <div className="skeleton skeleton-heading" style={{ width: '55%' }} />
      <div className="skeleton skeleton-line" style={{ width: '32%' }} />
      <div className="skeleton skeleton-line" style={{ width: '40%', marginBottom: '20px' }} />

      {/* Head-to-head (2 team rows + header) */}
      <div className="skeleton-block">
        <div className="skeleton skeleton-row" style={{ width: '100%' }} />
        <div className="skeleton skeleton-row" style={{ width: '100%' }} />
        <div className="skeleton skeleton-row" style={{ width: '100%' }} />
      </div>

      {/* Probable starters */}
      <div className="skeleton skeleton-line" style={{ width: '22%' }} />
      <div className="skeleton-block">
        <div className="skeleton skeleton-row" style={{ width: '100%' }} />
        <div className="skeleton skeleton-row" style={{ width: '100%' }} />
      </div>

      {/* What to Watch box */}
      <div className="skeleton skeleton-box" style={{ width: '100%' }} />

      {/* Players to Know + Lineups */}
      {[0, 1].map(i => (
        <div key={i} className="skeleton-block">
          <div className="skeleton skeleton-line" style={{ width: '18%' }} />
          {[0, 1, 2, 3, 4].map(j => (
            <div key={j} className="skeleton skeleton-row" style={{ width: '100%' }} />
          ))}
        </div>
      ))}
    </div>
  )
}
