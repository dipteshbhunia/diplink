# DipLink

All your investments (stocks, mutual funds, ETFs, gold, bonds) in one dashboard.
Flow: PAN + mobile -> consent -> OTP -> holdings fetched -> dashboard.

## Run locally
```
npm install
cp .env.example .env
npm run dev
```
Open http://localhost:3000. In test mode the OTP is shown on screen and printed in the terminal.

## Deploy on Render
1. Push this folder to a GitHub repository.
2. In Render: New > Web Service (or Blueprint, which reads render.yaml) and pick the repo.
3. Build command `npm install`, start command `npm start`.
4. Add the environment variables from `.env.example`.

## Two things that are NOT real until you set them up
**1. Real SMS OTP.** By default `OTP_PROVIDER=dev` and `DEV_SHOW_OTP=true`, which shows the OTP on screen.
That is for testing only. For real users:
- Create a Twilio Verify service (or adapt `lib/otp.js` to MSG91 or another provider).
- Set `OTP_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SID`, and `DEV_SHOW_OTP=false`.
- SMS in India usually needs sender/template (DLT) registration. Check this with your provider.

**2. Real holdings.** By default `PORTFOLIO_PROVIDER=mock`, which generates made-up holdings from the PAN.
Fetching a person's real holdings needs an RBI-licensed Account Aggregator and an FIU set-up
(or a partner that already has one). Implement the `aa()` function in `lib/portfolio.js`, return the same
holdings shape, and set `PORTFOLIO_PROVIDER=aa`. The frontend and API do not need to change.

## Before real users
- Replace the in-memory sessions with Redis or a database (they reset when the server restarts).
- Store consent records in a database.
- Add a privacy policy and a data-deletion route, and get legal review (PAN is sensitive personal data).
- Add historical price data for the trend chart (it is illustrative today).

## Files
- `server.js` - API: send OTP, verify OTP, fetch portfolio, logout; security headers and rate limits
- `lib/otp.js` - OTP providers (dev, Twilio Verify)
- `lib/portfolio.js` - portfolio providers (mock, Account Aggregator skeleton)
- `public/` - website (index.html, style.css, app.js, favicon.svg)
