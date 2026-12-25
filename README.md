# Lulli Imposter

A Christmas party game for one room, 2 to 40 people, each on their own phone. Everyone sees the secret word except the imposter, who only sees the category.

## Play
1. The host opens `/host`, signs in (`admin123` / `admin123`) and creates a game.
2. Everyone, host included, scans the QR code and joins by name.
3. The host picks the number of rounds (one per player at most, never more than 8) and starts.
4. Hold your card to peek. Give clues and vote out loud. The host taps who was voted out.

| Players | Voted out each time | Imposter wins when |
| --- | --- | --- |
| 2 to 4 | 1, in a single vote | they survive it |
| 5 or more | 2 | 4 or fewer remain |

Each round pays out $24: all of it to an imposter who gets away, or split between the survivors when the imposter is caught. Leftover dollars go to random survivors.

## Setup
1. On Vercel, connect a **Neon** database to the project (Storage tab). It sets `DATABASE_URL`.
2. Add `SESSION_SECRET` (`openssl rand -hex 32`).
3. Deploy. Migrations and the word list are applied during the build.

Locally: Node 22, `npm install`, copy `.env.example` to `.env`, then `npm run db:migrate` and `npm run dev`.

## Tests
```
npm run lint && npm run typecheck
npm test               # rules, payouts, secrecy, authorisation, concurrency
npm run build
npx playwright install chromium
npm run test:e2e       # 12 phones, dropped connections, rejoining
```
Tests need `TEST_DATABASE_URL`: a separate Neon branch, or a local Postgres on port 5432 with `npm run db:proxy` running and `LOCAL_WS_PROXY=127.0.0.1:5488`. They refuse to run against `DATABASE_URL`.

## How it works
- **Secrecy.** The imposter schedule is drawn once, when the game starts, and stays in the database. The shared state query reads secret columns for finished rounds only. A card is returned only to the player who holds it, and its text is on the page only while it's held.
- **Live sync.** WebSockets carry one message: "changed". Each phone then re-fetches its own authorised view. Postgres `LISTEN/NOTIFY` links server instances. When a socket drops, phones reconnect with backoff and poll every 2 seconds until it's back.
- **Coming back.** The seat is remembered by a cookie. Without it, a player taps their name to take the seat back. Everyone is told, and that round's card stays hidden, so claiming a name can't be used to peek.
- **Retries.** Every write locks the game row and says which round or vote it is for, so double taps apply once.
- **Voiding** pays nobody and leaves the schedule as drawn, adding one replacement round at the end.

`server.ts` is for local use only: Vercel does the WebSocket upgrade itself, plain Next.js can't.
