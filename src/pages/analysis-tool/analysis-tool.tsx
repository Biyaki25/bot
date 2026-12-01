import React from 'react';
import { Localize, localize } from '@deriv-com/translations';
import DigitDistribution from './digit-distribution';
import { ANALYSIS_WINDOW, computeDigitStats } from './digit-utils';
import useSyntheticSymbols from './use-synthetic-symbols';
import useTickDigits from './use-tick-digits';
import './analysis-tool.scss';

export const DEFAULT_ANALYSIS_SYMBOL = '1HZ10V';

type TAnalysisTool = {
    // Rendered under the Even/Odd bar; Manual Trader wires its preselect buttons in here.
    renderEvenOddActions?: (symbol: string) => React.ReactNode;
};

const AnalysisTool = ({ renderEvenOddActions }: TAnalysisTool) => {
    const symbols = useSyntheticSymbols();
    const [symbol, setSymbol] = React.useState(DEFAULT_ANALYSIS_SYMBOL);
    const [window_size, setWindowSize] = React.useState<number>(ANALYSIS_WINDOW.DEFAULT);
    const { digits, price, status, error } = useTickDigits(symbol, window_size);
    const { even_percentage, odd_percentage, total } = React.useMemo(() => computeDigitStats(digits), [digits]);

    React.useEffect(() => {
        if (symbols.length && !symbols.some(item => item.symbol === symbol)) setSymbol(symbols[0].symbol);
    }, [symbols, symbol]);

    const symbol_name = symbols.find(item => item.symbol === symbol)?.display_name ?? symbol;

    return (
        <div className='analysis-tool'>
            <div className='analysis-tool__body'>
                <div className='analysis-tool__toolbar'>
                    <label className='analysis-tool__field'>
                        <span>
                            <Localize i18n_default_text='Market' />
                        </span>
                        <select value={symbol} onChange={e => setSymbol(e.target.value)} disabled={!symbols.length}>
                            {(symbols.length ? symbols : [{ symbol, display_name: symbol_name }]).map(item => (
                                <option key={item.symbol} value={item.symbol}>
                                    {item.display_name}
                                </option>
                            ))}
                        </select>
                    </label>
                    <span className={`analysis-tool__status analysis-tool__status--${status}`}>
                        {status === 'live' && localize('Live')}
                        {status === 'loading' && localize('Loading ticks…')}
                        {status === 'error' && error}
                    </span>
                </div>

                <p className='analysis-tool__note'>
                    <Localize i18n_default_text='Statistics only: how often each last digit appeared in past ticks. Past frequencies do not predict the next tick, and this is not a trading signal.' />
                </p>

                {status === 'live' && digits.length < window_size && (
                    <p className='analysis-tool__note'>
                        <Localize
                            i18n_default_text='Only {{available}} ticks of history are available for this market, so the distribution uses {{available}} instead of {{requested}}.'
                            values={{ available: digits.length, requested: window_size }}
                        />
                    </p>
                )}

                <DigitDistribution
                    digits={digits}
                    symbolName={symbol_name}
                    price={price}
                    windowSize={window_size}
                    onWindowSizeChange={setWindowSize}
                />

                <section className='analysis-tool__card' aria-label={localize('Even and odd')}>
                    <h3 className='analysis-tool__card-title'>
                        <Localize i18n_default_text='Even / Odd' />
                    </h3>
                    <div className='analysis-tool__split'>
                        <span>
                            <Localize i18n_default_text='Even' /> {even_percentage.toFixed(1)}%
                        </span>
                        <span>
                            <Localize i18n_default_text='Odd' /> {odd_percentage.toFixed(1)}%
                        </span>
                    </div>
                    <div
                        className='analysis-tool__bar'
                        role='img'
                        aria-label={localize('Even {{even}}%, odd {{odd}}% of the last {{count}} ticks', {
                            even: even_percentage.toFixed(1),
                            odd: odd_percentage.toFixed(1),
                            count: total,
                        })}
                    >
                        <span
                            className='analysis-tool__bar-even'
                            style={{ width: `${total ? even_percentage : 50}%` }}
                        />
                        <span className='analysis-tool__bar-odd' />
                    </div>
                    {renderEvenOddActions?.(symbol)}
                </section>
            </div>
        </div>
    );
};

export default AnalysisTool;
