/**
 * js-lib 0.0.7-alpha.97 roots createAxiosClient at /api/v2 (#1539), so the push providers' paths
 * are V2 routes: odin-core's V2 public key is `notifications-pk`, and the peer push subscriptions
 * sit under /peer/notify.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios, { type InternalAxiosRequestConfig } from 'axios';
import { ApiType, DotYouClient } from '@homebase-id/js-lib/core';
import { WebPushProvider } from '@/lib/homebase/WebPushProvider';
import { PeerPushSubscriptionProvider } from '@/lib/homebase/PeerPushSubscriptionProvider';

const requested: string[] = [];
const createAxiosClient = DotYouClient.prototype.createAxiosClient;

beforeEach(() => {
    requested.length = 0;
    vi.spyOn(DotYouClient.prototype, 'createAxiosClient').mockImplementation(function (this: DotYouClient, options) {
        const http = createAxiosClient.call(this, options);
        http.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
            requested.push(`${config.method?.toUpperCase()} ${axios.getUri(config)}`);
            return { data: [], status: 200, statusText: 'OK', headers: {}, config };
        };
        return http;
    });
});

const client = new DotYouClient({ api: ApiType.App, hostIdentity: 'frodo.example.com' });

describe('push routes on V2', () => {
    it('reads the VAPID key from the V2 public keys', async () => {
        await new WebPushProvider(client).getPublicKey();

        expect(requested).toEqual(['GET https://frodo.example.com/api/v2/public/keys/notifications-pk']);
    });

    it('lists and changes peer push subscriptions under /peer/notify', async () => {
        const peer = new PeerPushSubscriptionProvider(client);
        await peer.list();
        await peer.subscribe('sam.example.com');

        expect(requested).toEqual([
            'GET https://frodo.example.com/api/v2/peer/notify/subscriptions/push-notification',
            'POST https://frodo.example.com/api/v2/peer/notify/subscriptions/push-notification',
        ]);
    });
});
