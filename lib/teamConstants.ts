// Team brand colors keyed by abbreviation (including alternate abbreviations).
// Shared by table team cells, leaderboards, and the divisions pages.
export const TEAM_COLORS: Record<string, string> = {
  LAD: '#005A9C', ATL: '#CE1141', NYY: '#1C2B52', BOS: '#BD3039',
  PIT: '#FDB827', MIN: '#D31145', SEA: '#0C2C56', CHC: '#0E3386',
  MIL: '#12284B', DET: '#0C2340', MIA: '#00A3E0', PHI: '#E81828',
  SD:  '#7B4F2E', SDP: '#7B4F2E',
  LAA: '#BA0021', TEX: '#003278', TOR: '#134A8E',
  HOU: '#002D62', NYM: '#002D72', SF:  '#FD5A1E', STL: '#C41E3A',
  CIN: '#C6011F', COL: '#33006F',
  ARI: '#A71930', AZ:  '#A71930',
  OAK: '#003831', ATH: '#003831',
  TB:  '#092C5C', TBR: '#092C5C',
  BAL: '#DF4601', CWS: '#27251F', CHA: '#27251F', KC:  '#004687', KCR: '#004687',
  CLE: '#00385D', WSH: '#AB0003', WAS: '#AB0003',
}

// Second team color for the two-tone table mark. Source: ESPN's team feed; where its
// alternate repeats the primary above, this uses ESPN's other listed color.
export const TEAM_SECONDARY_COLORS: Record<string, string> = {
  LAD: '#FFFFFF', ATL: '#0C2340', NYY: '#C4CED4', BOS: '#0D2B56',
  PIT: '#000000', MIN: '#031F40', SEA: '#005C5C', CHC: '#CC3433',
  MIL: '#FFC72C', DET: '#FF4713', MIA: '#000000', PHI: '#003278',
  SD:  '#FFC425', SDP: '#FFC425',
  LAA: '#C4CED4', TEX: '#C0111F', TOR: '#6CACE5',
  HOU: '#EB6E1F', NYM: '#FF5910', SF:  '#000000', STL: '#001541',
  CIN: '#FFFFFF', COL: '#000000',
  ARI: '#000000', AZ:  '#000000',
  OAK: '#EFB21E', ATH: '#EFB21E',
  TB:  '#8FBCE6', TBR: '#8FBCE6',
  BAL: '#000000', CWS: '#C4CED4', CHA: '#C4CED4', KC:  '#7AB2DD', KCR: '#7AB2DD',
  CLE: '#E31937', WSH: '#11225B', WAS: '#11225B',
}

const DISPLAY_ABBREVS: Record<string, string> = { KCR: 'KC', TBR: 'TB', CHA: 'CWS', WAS: 'WSH', ARI: 'AZ' }

/** One spelling per team on screen, matching the standings feed. Display only: park factors use the raw codes. */
export function displayAbbrev(abbreviation: string): string {
  return DISPLAY_ABBREVS[abbreviation] ?? abbreviation
}
