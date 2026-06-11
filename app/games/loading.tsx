// Skeleton mirroring the games page layout: hero strip, date nav, slate table.
export default function GamesLoading() {
  return (
    <div>
      {/* Hero strip placeholder */}
      <div className="hero-strip" style={{
        margin: '0 -12px 16px',
        padding: '20px 24px 18px',
        background: 'var(--color-body-bg)',
        borderBottom: '1px solid var(--color-hero-border)',
      }}>
        <span className="skeleton" style={{ width: '110px', height: '22px' }} />
        <div style={{ marginTop: '8px' }}>
          <span className="skeleton" style={{ width: '320px', maxWidth: '80%', height: '10px' }} />
        </div>
      </div>

      {/* Date nav placeholder */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '14px 0 12px' }}>
        <span className="skeleton" style={{ width: '62px', height: '33px' }} />
        <span className="skeleton" style={{ width: '190px', height: '20px' }} />
        <span className="skeleton" style={{ width: '62px', height: '33px' }} />
      </div>

      {/* Slate table skeleton */}
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th className="col-sticky th-left">Matchup</th>
              <th className="col-starters th-left">Starters</th>
              <th>Time / Score</th>
              <th colSpan={2}>Quality</th>
              <th>Projected</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 12 }).map((_, i) => (
              <tr key={i} className={`skeleton-row ${i % 2 === 0 ? 'row-even' : 'row-odd'}`}>
                <td className="col-sticky td-left">
                  <span className="skeleton" style={{ width: '150px' }} />
                </td>
                <td className="col-starters td-left">
                  <span className="skeleton" style={{ width: '110px' }} />
                </td>
                <td><span className="skeleton" style={{ width: '70px' }} /></td>
                <td colSpan={2}><span className="skeleton" style={{ width: '42px' }} /></td>
                <td><span className="skeleton" style={{ width: '58px' }} /></td>
                <td><span className="skeleton" style={{ width: '64px' }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
