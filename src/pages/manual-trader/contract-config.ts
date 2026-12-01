export type TTradeType = 'rise_fall' | 'even_odd' | 'over_under';
export type TContractType = 'CALL' | 'PUT' | 'DIGITEVEN' | 'DIGITODD' | 'DIGITOVER' | 'DIGITUNDER';
export type TDurationUnit = 't' | 's' | 'm';

export const STAKE_LIMITS = Object.freeze({ MIN: 0.35, MAX: 100, DEFAULT: 1 });

// Quotes older than this can't be bought: the price shown may no longer be the price paid.
export const QUOTE_STALE_MS = 5000;

type TTradeTypeConfig = {
    label: string;
    contracts: [TContractType, TContractType];
    contract_labels: [string, string];
    units: TDurationUnit[];
    has_barrier: boolean;
};

export const TRADE_TYPES: Record<TTradeType, TTradeTypeConfig> = {
    rise_fall: {
        label: 'Rise/Fall',
        contracts: ['CALL', 'PUT'],
        contract_labels: ['Rise', 'Fall'],
        units: ['t', 's', 'm'],
        has_barrier: false,
    },
    even_odd: {
        label: 'Even/Odd',
        contracts: ['DIGITEVEN', 'DIGITODD'],
        contract_labels: ['Even', 'Odd'],
        units: ['t'],
        has_barrier: false,
    },
    over_under: {
        label: 'Over/Under',
        contracts: ['DIGITOVER', 'DIGITUNDER'],
        contract_labels: ['Over', 'Under'],
        units: ['t'],
        has_barrier: true,
    },
};

export const DURATION_LIMITS: Record<TDurationUnit, { min: number; max: number; label: string }> = {
    t: { min: 1, max: 10, label: 'Ticks' },
    s: { min: 15, max: 3600, label: 'Seconds' },
    m: { min: 1, max: 60, label: 'Minutes' },
};

// Over 9 and Under 0 can never win, so the API rejects them.
export const getBarrierRange = (contract_type: TContractType) =>
    contract_type === 'DIGITOVER' ? { min: 0, max: 8 } : { min: 1, max: 9 };

export const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export const isStakeValid = (stake: number) =>
    Number.isFinite(stake) && stake >= STAKE_LIMITS.MIN && stake <= STAKE_LIMITS.MAX;

export type TProposalParams = {
    amount: number;
    basis: 'stake';
    contract_type: TContractType;
    currency: string;
    duration: number;
    duration_unit: TDurationUnit;
    underlying_symbol: string;
    barrier?: string;
};

export const buildProposalParams = ({
    stake,
    contract_type,
    currency,
    duration,
    duration_unit,
    symbol,
    barrier,
}: {
    stake: number;
    contract_type: TContractType;
    currency: string;
    duration: number;
    duration_unit: TDurationUnit;
    symbol: string;
    barrier: number;
}): TProposalParams => ({
    amount: stake,
    basis: 'stake',
    contract_type,
    currency,
    duration,
    duration_unit,
    underlying_symbol: symbol,
    // Digit prediction goes in `barrier` as a string (proposal schema).
    ...(contract_type === 'DIGITOVER' || contract_type === 'DIGITUNDER' ? { barrier: String(barrier) } : {}),
});
