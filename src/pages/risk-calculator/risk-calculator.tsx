import { observer } from 'mobx-react-lite';
import { DBOT_TABS } from '@/constants/bot-contents';
import { useStore } from '@/hooks/useStore';
import MartingaleCalculator from './martingale-calculator';
import './risk-calculator.scss';

const FALLBACK_CURRENCY = 'KES';

const RiskCalculator = observer(() => {
    const { client, trade_setup, dashboard } = useStore();
    const account_currency = client.is_logged_in ? client.currency : '';
    const currency = account_currency || FALLBACK_CURRENCY;

    return (
        <div className='risk-calculator'>
            <div className='risk-calculator__body'>
                <MartingaleCalculator
                    currency={currency}
                    // Only offered with a logged-in account, so the figures are in the bot's own currency.
                    onUseValues={
                        account_currency
                            ? (result, inputs) => {
                                  trade_setup.setStake(result.stake);
                                  trade_setup.setTakeProfit(result.take_profit);
                                  trade_setup.setStopLoss(result.stop_loss);
                                  trade_setup.setMartingaleSize(inputs.multiplier);
                                  dashboard.setActiveTab(DBOT_TABS.TRADE_SETUP);
                              }
                            : undefined
                    }
                />
            </div>
        </div>
    );
});

export default RiskCalculator;
