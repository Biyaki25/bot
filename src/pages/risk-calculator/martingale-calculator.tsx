import React from 'react';
import classNames from 'classnames';
import { Localize, localize } from '@deriv-com/translations';
import {
    calculateMartingale,
    MARTINGALE_DEFAULTS,
    MAX_LOSSES_IN_ROW,
    TMartingaleInputs,
    TMartingaleResult,
    validateInputs,
} from './martingale-utils';
import './martingale-calculator.scss';

type TMartingaleCalculator = {
    currency: string;
    // Shown only when the values can be applied to the bot (e.g. logged in with the same currency).
    onUseValues?: (result: TMartingaleResult, inputs: TMartingaleInputs) => void;
};

type TField = {
    name: keyof TMartingaleInputs;
    label: string;
    min: number;
    max?: number;
    step: number;
    suffix?: string;
};

const MartingaleCalculator = ({ currency, onUseValues }: TMartingaleCalculator) => {
    const [values, setValues] = React.useState<Record<keyof TMartingaleInputs, string>>({
        capital: String(MARTINGALE_DEFAULTS.capital),
        stake_percent: String(MARTINGALE_DEFAULTS.stake_percent),
        take_profit_multiple: String(MARTINGALE_DEFAULTS.take_profit_multiple),
        losses_in_row: String(MARTINGALE_DEFAULTS.losses_in_row),
        multiplier: String(MARTINGALE_DEFAULTS.multiplier),
    });
    const [applied, setApplied] = React.useState(false);

    const inputs: TMartingaleInputs = {
        capital: Number(values.capital),
        stake_percent: Number(values.stake_percent),
        take_profit_multiple: Number(values.take_profit_multiple),
        losses_in_row: Number(values.losses_in_row),
        multiplier: Number(values.multiplier),
    };
    const errors = validateInputs(inputs);
    const is_valid = Object.keys(errors).length === 0;
    const result = is_valid ? calculateMartingale(inputs) : null;
    const money = (value: number) =>
        `${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

    const fields: TField[] = [
        { name: 'capital', label: localize('Initial capital ({{currency}})', { currency }), min: 1, step: 1 },
        { name: 'stake_percent', label: localize('Stake (% of capital)'), min: 0.01, max: 100, step: 0.5, suffix: '%' },
        { name: 'take_profit_multiple', label: localize('Take profit (× stake)'), min: 0.1, step: 0.5, suffix: '×' },
        {
            name: 'losses_in_row',
            label: localize('Losses in a row to survive (max {{max}})', { max: MAX_LOSSES_IN_ROW }),
            min: 1,
            max: MAX_LOSSES_IN_ROW,
            step: 1,
        },
        { name: 'multiplier', label: localize('Multiplier after a loss'), min: 1, step: 0.1, suffix: '×' },
    ];

    let severity = 'low';
    if (result && result.stop_loss_percent >= 50) severity = 'high';
    else if (result && result.stop_loss_percent >= 20) severity = 'medium';

    return (
        <section className='martingale-calculator' aria-label={localize('Martingale risk calculator')}>
            <div className='martingale-calculator__card'>
                <h3 className='martingale-calculator__title'>
                    <Localize i18n_default_text='Martingale risk calculator' />
                </h3>
                <div className='martingale-calculator__fields'>
                    {fields.map(({ name, label, min, max, step, suffix }) => (
                        <label key={name} className='martingale-calculator__field'>
                            <span>{label}</span>
                            <span className='martingale-calculator__input'>
                                <input
                                    type='number'
                                    inputMode='decimal'
                                    min={min}
                                    max={max}
                                    step={step}
                                    value={values[name]}
                                    aria-invalid={!!errors[name]}
                                    onChange={e => {
                                        setApplied(false);
                                        setValues(prev => ({ ...prev, [name]: e.target.value }));
                                    }}
                                />
                                {suffix && <span className='martingale-calculator__suffix'>{suffix}</span>}
                            </span>
                            {errors[name] && <span className='martingale-calculator__error'>{errors[name]}</span>}
                        </label>
                    ))}
                </div>
            </div>

            {result && (
                <>
                    <dl className='martingale-calculator__summary'>
                        <div>
                            <dt>
                                <Localize i18n_default_text='Stake' />
                            </dt>
                            <dd>{money(result.stake)}</dd>
                        </div>
                        <div>
                            <dt>
                                <Localize i18n_default_text='Take profit' />
                            </dt>
                            <dd className='martingale-calculator__profit'>{money(result.take_profit)}</dd>
                        </div>
                        <div>
                            <dt>
                                <Localize i18n_default_text='Stop loss' />
                            </dt>
                            <dd className='martingale-calculator__loss'>{money(result.stop_loss)}</dd>
                        </div>
                    </dl>

                    <p
                        className={classNames(
                            'martingale-calculator__warning',
                            `martingale-calculator__warning--${severity}`
                        )}
                        role='note'
                    >
                        <Localize
                            i18n_default_text='{{count}} losses in a row would cost {{amount}}, which is {{percent}}% of your capital. Losing streaks longer than this can and do happen.'
                            values={{
                                count: inputs.losses_in_row,
                                amount: money(result.stop_loss),
                                percent: result.stop_loss_percent.toFixed(1),
                            }}
                        />
                    </p>

                    <div className='martingale-calculator__card'>
                        <table className='martingale-calculator__table'>
                            <thead>
                                <tr>
                                    <th scope='col'>
                                        <Localize i18n_default_text='Step' />
                                    </th>
                                    <th scope='col'>
                                        <Localize i18n_default_text='Stake' />
                                    </th>
                                    <th scope='col'>
                                        <Localize i18n_default_text='Total lost if this loses' />
                                    </th>
                                    <th scope='col'>
                                        <Localize i18n_default_text='% of capital' />
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {result.steps.map(({ step, stake, total_lost }) => (
                                    <tr key={step}>
                                        <td>{step}</td>
                                        <td>{money(stake)}</td>
                                        <td>{money(total_lost)}</td>
                                        <td>{((total_lost / inputs.capital) * 100).toFixed(1)}%</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {onUseValues && (
                        <div className='martingale-calculator__apply'>
                            <button
                                type='button'
                                className='martingale-calculator__button'
                                onClick={() => {
                                    onUseValues(result, inputs);
                                    setApplied(true);
                                }}
                            >
                                <Localize i18n_default_text='Use these values' />
                            </button>
                            <span className='martingale-calculator__hint'>
                                {applied
                                    ? localize('Applied to Trade Setup. Review them there before running the bot.')
                                    : localize(
                                          'Fills stake, take profit, stop loss and martingale size in Trade Setup.'
                                      )}
                            </span>
                        </div>
                    )}
                </>
            )}
        </section>
    );
};

export default MartingaleCalculator;
