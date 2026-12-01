import { calculateMartingale, MARTINGALE_DEFAULTS, validateInputs } from '../martingale-utils';

describe('martingale-utils', () => {
    it('matches the defaults: 2% of 1000, 4 losses doubling', () => {
        const result = calculateMartingale(MARTINGALE_DEFAULTS);
        expect(result.stake).toBe(20);
        expect(result.take_profit).toBe(100);
        expect(result.steps.map(step => step.stake)).toEqual([20, 40, 80, 160]);
        expect(result.stop_loss).toBe(300);
        expect(result.stop_loss_percent).toBe(30);
    });

    it('handles a multiplier of 1 (flat staking)', () => {
        const result = calculateMartingale({ ...MARTINGALE_DEFAULTS, multiplier: 1, losses_in_row: 3 });
        expect(result.stop_loss).toBe(60);
    });

    it('rejects out-of-range inputs', () => {
        expect(validateInputs({ ...MARTINGALE_DEFAULTS, losses_in_row: 11 })).toHaveProperty('losses_in_row');
        expect(validateInputs({ ...MARTINGALE_DEFAULTS, losses_in_row: 2.5 })).toHaveProperty('losses_in_row');
        expect(validateInputs({ ...MARTINGALE_DEFAULTS, capital: 0 })).toHaveProperty('capital');
        expect(validateInputs({ ...MARTINGALE_DEFAULTS, multiplier: 0.5 })).toHaveProperty('multiplier');
        expect(validateInputs(MARTINGALE_DEFAULTS)).toEqual({});
    });
});
