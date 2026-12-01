import React from 'react';
import classNames from 'classnames';
import { Localize, localize } from '@deriv-com/translations';
import { ANALYSIS_WINDOW, clampWindowSize, computeDigitStats, getExtremes } from './digit-utils';
import './digit-distribution.scss';

type TDigitDistribution = {
    digits: number[]; // last digit of each tick, oldest first
    symbolName: string;
    price: string;
    windowSize: number;
    onWindowSizeChange: (size: number) => void;
};

const DigitDistribution = ({ digits, symbolName, price, windowSize, onWindowSizeChange }: TDigitDistribution) => {
    const [draft, setDraft] = React.useState(String(windowSize));
    React.useEffect(() => setDraft(String(windowSize)), [windowSize]);

    const stats = React.useMemo(() => computeDigitStats(digits), [digits]);
    const { most, least } = getExtremes(stats.counts);
    const current_digit = digits.length ? digits[digits.length - 1] : null;

    const commitDraft = () => {
        const next = clampWindowSize(Number(draft));
        setDraft(String(next));
        if (next !== windowSize) onWindowSizeChange(next);
    };

    return (
        <section className='digit-distribution' aria-label={localize('Digit distribution')}>
            <div className='digit-distribution__header'>
                <div className='digit-distribution__market'>
                    <span className='digit-distribution__symbol'>{symbolName}</span>
                    <span className='digit-distribution__price'>{price || '—'}</span>
                </div>
                <label className='digit-distribution__window'>
                    <span>
                        <Localize i18n_default_text='Ticks window' />
                    </span>
                    <input
                        type='number'
                        min={ANALYSIS_WINDOW.MIN}
                        max={ANALYSIS_WINDOW.MAX}
                        step={50}
                        value={draft}
                        onChange={e => setDraft(e.target.value)}
                        onBlur={commitDraft}
                        onKeyDown={e => e.key === 'Enter' && commitDraft()}
                    />
                </label>
            </div>

            <h3 className='digit-distribution__title'>
                <Localize
                    i18n_default_text='Last {{count}} ticks digit distribution'
                    values={{ count: stats.total || windowSize }}
                />
            </h3>

            <ol className='digit-distribution__digits'>
                {stats.percentages.map((percentage, digit) => (
                    <li
                        key={digit}
                        className={classNames('digit-distribution__digit', {
                            'digit-distribution__digit--most': most.includes(digit),
                            'digit-distribution__digit--least': least.includes(digit),
                            'digit-distribution__digit--current': digit === current_digit,
                        })}
                        aria-current={digit === current_digit ? 'true' : undefined}
                    >
                        <span className='digit-distribution__circle'>
                            <span className='digit-distribution__number'>{digit}</span>
                            <span className='digit-distribution__percentage'>{percentage.toFixed(1)}%</span>
                        </span>
                        <span className='digit-distribution__arrow' aria-hidden />
                    </li>
                ))}
            </ol>

            <ul className='digit-distribution__legend'>
                <li className='digit-distribution__legend-item digit-distribution__legend-item--most'>
                    <Localize i18n_default_text='Most frequent' />
                </li>
                <li className='digit-distribution__legend-item digit-distribution__legend-item--least'>
                    <Localize i18n_default_text='Least frequent' />
                </li>
                <li className='digit-distribution__legend-item digit-distribution__legend-item--current'>
                    <Localize i18n_default_text='Current digit' />
                </li>
            </ul>
        </section>
    );
};

export default DigitDistribution;
