import { makeAutoObservable, runInAction } from 'mobx';
import { TContractType, TProposalParams, TTradeType } from './contract-config';
import {
    getOptionsAccounts,
    getSignedOutReason,
    getTradingSocketUrl,
    hasOptionsAccessToken,
    onOptionsAuthChange,
    TAccountType,
    TOptionsAccount,
} from './options-auth';
import TradingSocket, { getErrorMessage } from './trading-socket';

export type TTradeStatus = 'idle' | 'buying' | 'open' | 'selling' | 'closed';

export type TOpenContract = {
    contract_id: number;
    contract_type: TContractType;
    buy_price: number;
    payout: number;
    profit: number;
    status: string;
    is_sold: boolean;
    is_valid_to_sell: boolean;
    bid_price?: number;
    currency: string;
};

type TPocMessage = {
    proposal_open_contract?: {
        profit?: number;
        status?: string;
        is_sold?: number | boolean;
        is_valid_to_sell?: number | boolean;
        bid_price?: number;
        buy_price?: number;
        payout?: number;
        sell_price?: number;
    };
};

type TBuyResponse = { buy?: { contract_id: number; buy_price: number; payout: number } };

// Manual Trader state, kept outside React so an open contract survives tab switches.
// Safety rules enforced here (the UI also disables the controls):
// - demo by default; a real-account trade needs an explicit confirmation once per session
// - one open trade at a time, and no second buy while one is in flight
// - nothing is ever bought without a user click
class ManualTraderStore {
    account_type: TAccountType = 'demo';
    is_real_confirmed = false;
    has_token = hasOptionsAccessToken();
    accounts: TOptionsAccount[] = [];
    accounts_error = '';
    is_loading_accounts = false;
    signed_out_reason = getSignedOutReason();

    status: TTradeStatus = 'idle';
    contract: TOpenContract | null = null;
    message = '';
    message_kind: 'info' | 'win' | 'loss' | 'error' = 'info';

    // Set by the Analysis Tool's Even/Odd buttons; consumed once by the Manual Trader form.
    prefill: { symbol: string; trade_type: TTradeType } | null = null;

    private socket: TradingSocket | null = null;

    constructor() {
        makeAutoObservable<ManualTraderStore, 'socket'>(this, { socket: false });
        onOptionsAuthChange(() => {
            runInAction(() => {
                this.has_token = hasOptionsAccessToken();
                this.signed_out_reason = getSignedOutReason();
                if (!this.has_token) {
                    this.accounts = [];
                    this.accounts_error = '';
                }
                // Every new session starts on demo; real needs its confirmation again.
                if (!this.is_busy) this.account_type = 'demo';
                this.is_real_confirmed = false;
            });
            if (this.has_token) this.loadAccounts();
        });
        // The token can arrive before this store exists (the OAuth callback runs before the tab loads).
        if (this.has_token) this.loadAccounts();
    }

    get account() {
        return this.accounts.find(item => item.account_type === this.account_type && item.status === 'active') ?? null;
    }

    get is_busy() {
        return this.status === 'buying' || this.status === 'open' || this.status === 'selling';
    }

    get needs_real_confirmation() {
        return this.account_type === 'real' && !this.is_real_confirmed;
    }

    setAccountType = (account_type: TAccountType) => {
        if (this.is_busy) return;
        this.account_type = account_type;
    };

    confirmReal = () => {
        this.is_real_confirmed = true;
    };

    setPrefill = (prefill: ManualTraderStore['prefill']) => {
        this.prefill = prefill;
    };

    takePrefill = () => {
        const { prefill } = this;
        this.prefill = null;
        return prefill;
    };

    loadAccounts = async () => {
        this.is_loading_accounts = true;
        try {
            const accounts = await getOptionsAccounts();
            runInAction(() => {
                this.accounts = accounts ?? [];
                this.accounts_error = '';
            });
        } catch (e) {
            runInAction(() => (this.accounts_error = getErrorMessage(e, 'Could not load your trading accounts.')));
        } finally {
            runInAction(() => (this.is_loading_accounts = false));
        }
    };

    private setMessage(message: string, kind: ManualTraderStore['message_kind']) {
        this.message = message;
        this.message_kind = kind;
    }

    // `max_price` is the ask price the user saw: the server rejects the buy if the price has moved above it.
    buy = async (params: TProposalParams, max_price: number) => {
        const { account } = this;
        if (this.is_busy || !account || this.needs_real_confirmation) return;
        if (account.currency !== params.currency) {
            this.setMessage('The quote currency does not match your account. Wait for a fresh quote.', 'error');
            return;
        }

        this.status = 'buying';
        this.contract = null;
        this.setMessage('Placing your trade…', 'info');
        const socket = new TradingSocket();
        this.socket = socket;

        try {
            await socket.open(await getTradingSocketUrl(account), () => this.onConnectionLost(socket));
            // Bought by parameters rather than by the public socket's proposal id, which may not be valid
            // on this separate connection; `price` still caps what is paid.
            const response = (await socket.send({
                buy: '1',
                price: max_price,
                parameters: params,
            })) as TBuyResponse;
            const bought = response.buy;
            if (!bought?.contract_id) throw new Error('The trade was not confirmed.');

            runInAction(() => {
                this.status = 'open';
                this.contract = {
                    contract_id: bought.contract_id,
                    contract_type: params.contract_type,
                    buy_price: Number(bought.buy_price),
                    payout: Number(bought.payout),
                    profit: 0,
                    status: 'open',
                    is_sold: false,
                    is_valid_to_sell: false,
                    currency: params.currency,
                };
                this.setMessage('Trade open.', 'info');
            });

            await socket.send({ proposal_open_contract: 1, contract_id: bought.contract_id, subscribe: 1 }, message =>
                this.onContractUpdate(message as TPocMessage)
            );
        } catch (e) {
            runInAction(() => {
                const was_open = this.status === 'open';
                this.status = was_open ? 'closed' : 'idle';
                this.setMessage(
                    was_open
                        ? `Lost the live connection to your open trade. Check its result in your Deriv statement. (${getErrorMessage(e)})`
                        : getErrorMessage(e, 'The trade could not be placed.'),
                    'error'
                );
            });
            this.closeSocket();
        }
    };

    sell = async () => {
        const { contract, socket } = this;
        if (this.status !== 'open' || !contract?.is_valid_to_sell || !socket) return;
        this.status = 'selling';
        try {
            // `price` is the minimum accepted: the current bid the user saw.
            await socket.send({ sell: contract.contract_id, price: contract.bid_price ?? 0 });
        } catch (e) {
            runInAction(() => {
                if (this.status === 'selling') this.status = 'open';
                this.setMessage(getErrorMessage(e, 'Could not sell the contract.'), 'error');
            });
        }
    };

    private onContractUpdate(message: TPocMessage) {
        const poc = message.proposal_open_contract;
        if (!poc || !this.contract) return;
        const is_sold = !!poc.is_sold;
        const profit = Number(poc.profit ?? this.contract.profit);
        this.contract = {
            ...this.contract,
            profit,
            status: poc.status ?? this.contract.status,
            is_sold,
            is_valid_to_sell: !!poc.is_valid_to_sell,
            bid_price: poc.bid_price,
        };
        if (!is_sold) return;

        this.status = 'closed';
        const amount = `${Math.abs(profit).toFixed(2)} ${this.contract.currency}`;
        if (profit > 0) this.setMessage(`You won ${amount}.`, 'win');
        else if (profit < 0) this.setMessage(`You lost ${amount}.`, 'loss');
        else this.setMessage('Contract closed with no profit or loss.', 'info');
        this.closeSocket();
    }

    private onConnectionLost(socket: TradingSocket) {
        if (this.socket !== socket) return;
        this.socket = null;
        if (this.status === 'open' || this.status === 'selling') {
            this.status = 'closed';
            this.setMessage(
                'Lost the live connection to your open trade. Check its result in your Deriv statement.',
                'error'
            );
        }
    }

    private closeSocket() {
        this.socket?.close();
        this.socket = null;
    }
}

export const manual_trader_store = new ManualTraderStore();
