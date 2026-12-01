import { useEffect, useState } from 'react';
import { api_base } from '@/external/bot-skeleton';
import { TProposalParams } from './contract-config';
import { getErrorMessage } from './trading-socket';

export type TQuote = {
    id: string;
    ask_price: number;
    payout: number;
    spot?: number;
    received_at: number;
};

type TSubscription = { unsubscribe: () => void };
type TProposalMessage = { proposal?: { id: string; ask_price: number; payout: number; spot?: number } };
type TSubscribableApi = {
    subscribe: (request: Record<string, unknown>) => {
        subscribe: (next: (message: TProposalMessage) => void, error: (e: unknown) => void) => TSubscription;
    };
};

const DEBOUNCE_MS = 300;

// Streams a price quote on api_base's shared public socket (no auth needed). Unsubscribing the observable
// makes DerivAPIBasic send `forget` for the stream.
const useProposal = (params: TProposalParams | null) => {
    const [quote, setQuote] = useState<TQuote | null>(null);
    const [error, setError] = useState('');
    const key = params ? JSON.stringify(params) : '';

    useEffect(() => {
        setQuote(null);
        setError('');
        if (!key) return undefined;

        let subscription: TSubscription | null = null;
        let is_active = true;
        const timer = setTimeout(() => {
            const api = api_base.api as unknown as TSubscribableApi | null;
            if (!api) {
                setError('Not connected. Waiting for the market data connection…');
                return;
            }
            subscription = api.subscribe({ proposal: 1, subscribe: 1, ...JSON.parse(key) }).subscribe(
                ({ proposal }) => {
                    if (!is_active || !proposal) return;
                    setError('');
                    setQuote({
                        id: proposal.id,
                        ask_price: Number(proposal.ask_price),
                        payout: Number(proposal.payout),
                        spot: proposal.spot,
                        received_at: Date.now(),
                    });
                },
                e => {
                    if (!is_active) return;
                    setQuote(null);
                    setError(getErrorMessage((e as { error?: unknown })?.error ?? e, 'Quote unavailable.'));
                }
            );
        }, DEBOUNCE_MS);

        return () => {
            is_active = false;
            clearTimeout(timer);
            subscription?.unsubscribe();
        };
    }, [key]);

    return { quote, error };
};

export default useProposal;
