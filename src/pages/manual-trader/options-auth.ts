import { getAppId } from '@/components/shared';

// Authenticated trading on Deriv's options API (https://developers.deriv.com/docs/options/websocket/):
// GET  /trading/v1/options/accounts              -> { data: [{ account_id, currency, account_type, status, ... }] }
// POST /trading/v1/options/accounts/{id}/otp      -> { data: { url: 'wss://.../options/ws/{demo|real}?otp=...' } }
// Both take `Authorization: Bearer <OAuth2 access token or PAT>`. The OTP is single use and valid for 120 s.
//
// The legacy per-account tokens this app stores at login are not documented as valid here, so trading
// stays disabled until an options access token is provided. The token is held in memory only: never
// persisted, logged or put in a URL.
const OPTIONS_API_BASE = 'https://api.derivws.com/trading/v1/options';
const TRADING_WS_HOST = 'api.derivws.com';
const GENERIC_APP_ID = '1089';

export type TAccountType = 'demo' | 'real';

export type TOptionsAccount = {
    account_id: string;
    currency: string;
    account_type: TAccountType;
    status: 'active' | 'inactive';
    balance: number;
};

let access_token: string | null = null;
const listeners = new Set<() => void>();

export const setOptionsAccessToken = (token: string | null) => {
    access_token = token || null;
    listeners.forEach(listener => listener());
};

export const hasOptionsAccessToken = () => !!access_token;

export const onOptionsAuthChange = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const buildHeaders = () => {
    if (!access_token) throw new Error('Not signed in for options trading.');
    const headers: Record<string, string> = { Authorization: `Bearer ${access_token}` };
    // Required for personal access tokens. Never send the generic fallback app id.
    const app_id = String(getAppId() ?? '');
    if (app_id && app_id !== GENERIC_APP_ID) headers['Deriv-App-ID'] = app_id;
    return headers;
};

const request = async <T>(path: string, method: 'GET' | 'POST'): Promise<T> => {
    const response = await fetch(`${OPTIONS_API_BASE}${path}`, { method, headers: buildHeaders() });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
        const message = body?.errors?.[0]?.message ?? `Request failed (${response.status}).`;
        if (response.status === 401) setOptionsAccessToken(null);
        throw new Error(message);
    }
    return body.data as T;
};

export const getOptionsAccounts = () => request<TOptionsAccount[]>('/accounts', 'GET');

// Returns the one-time WebSocket URL, after checking it points at the expected Deriv socket for the account type.
export const getTradingSocketUrl = async (account: TOptionsAccount) => {
    const { url } = await request<{ url: string }>(`/accounts/${encodeURIComponent(account.account_id)}/otp`, 'POST');
    const parsed = new URL(url);
    if (
        parsed.protocol !== 'wss:' ||
        parsed.hostname !== TRADING_WS_HOST ||
        !parsed.pathname.endsWith(`/options/ws/${account.account_type}`)
    ) {
        throw new Error('Unexpected trading socket address.');
    }
    return url;
};
