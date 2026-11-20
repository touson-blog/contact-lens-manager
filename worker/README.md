# contact-lens-push (Cloudflare Worker)

Sends a Web Push every day at 21:00 JST, based on the exchange date stored in KV.

| Days until exchange | Notification |
|---|---|
| 1 (day before) | 明日はコンタクト交換日 |
| 0 (exchange day) | 今日はコンタクト交換日 |
| Negative (overdue) | 交換日をN日過ぎています (daily until a new exchange is recorded) |

## Deploy

```sh
cd worker
npx wrangler login
npx wrangler kv namespace create SUBS        # put the printed id into wrangler.toml
npx web-push generate-vapid-keys             # outputs a Public / Private key pair
npx wrangler secret put VAPID_PUBLIC_KEY
npx wrangler secret put VAPID_PRIVATE_KEY
# change VAPID_SUBJECT in wrangler.toml to your own email address
npx wrangler deploy                          # copy the printed workers.dev URL into ../config.js
```

## API

- `GET /vapid-public-key`
- `POST /sync` `{subscription, nextDate}` registers or updates the subscription and its exchange date
- `POST /unsubscribe` `{subscription}`
- `POST /test` `{subscription}` sends a test notification immediately
