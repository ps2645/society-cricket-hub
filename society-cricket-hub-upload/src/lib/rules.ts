export interface BidSlab {
  upTo: number;
  step: number;
}

export interface TournamentRules {
  oversPerInnings: number;
  maxOversPerBowler: number;
  wideRuns: number;
  wideReball: boolean;
  noBallRuns: number;
  noBallReball: boolean;
  lbwEnabled: boolean;
  wallRunsEnabled: boolean;
  wallRunsValue: number;
  negativeRunsOnOut: number;
  lastManBatting: boolean;
  pointsWin: number;
  pointsTie: number;
  pointsNR: number;
  auctionDefaultPurse: number;
  auctionMinSquad: number;
  auctionMaxSquad: number;
  auctionBidSlabs: BidSlab[];
}

export const DEFAULT_RULES: TournamentRules = {
  oversPerInnings: 6,
  maxOversPerBowler: 2,
  wideRuns: 1,
  wideReball: true,
  noBallRuns: 1,
  noBallReball: true,
  lbwEnabled: false,
  wallRunsEnabled: false,
  wallRunsValue: 1,
  negativeRunsOnOut: 0,
  lastManBatting: true,
  pointsWin: 2,
  pointsTie: 1,
  pointsNR: 1,
  auctionDefaultPurse: 10000,
  auctionMinSquad: 7,
  auctionMaxSquad: 12,
  auctionBidSlabs: [
    { upTo: 500, step: 50 },
    { upTo: 2000, step: 100 },
    { upTo: 999999, step: 250 },
  ],
};

export function parseRules(rulesJson?: string | null): TournamentRules {
  if (!rulesJson) return DEFAULT_RULES;
  try {
    const parsed = JSON.parse(rulesJson);
    return {
      ...DEFAULT_RULES,
      ...parsed,
      auctionBidSlabs: Array.isArray(parsed.auctionBidSlabs) && parsed.auctionBidSlabs.length > 0
        ? parsed.auctionBidSlabs
        : DEFAULT_RULES.auctionBidSlabs,
    };
  } catch {
    return DEFAULT_RULES;
  }
}

export function formatOvers(legalBalls: number): string {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

export function ballsToDecimalOvers(legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return legalBalls / 6;
}

export function getNextBidIncrement(currentBid: number, slabs: BidSlab[]): number {
  for (const slab of slabs) {
    if (currentBid < slab.upTo) return slab.step;
  }
  return slabs[slabs.length - 1]?.step ?? 100;
}

export function calcMaxAllowedBid(params: {
  purseTotal: number;
  purseSpent: number;
  currentSquadSize: number;
  minSquad: number;
  minBasePrice: number;
}): number {
  const remainingPurse = params.purseTotal - params.purseSpent;
  const slotsRemainingAfterThis = Math.max(0, params.minSquad - params.currentSquadSize - 1);
  return Math.max(0, remainingPurse - slotsRemainingAfterThis * params.minBasePrice);
}
