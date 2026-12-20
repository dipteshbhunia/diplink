# DipLink (personal)

A private dashboard for your own investments.
- Sign in with a password only you know.
- Upload your MFCentral CAS PDF to load your real mutual fund holdings, with latest NAVs from AMFI.
- Add stocks, ETFs, gold and bonds by hand or by CSV.
- Your holdings are stored in your browser only. The server keeps nothing.

## Run locally
```
npm install
cp .env.example .env     (then set DIPLINK_PASSWORD)
npm run dev
```

## Deploy on Render
1. Replace the files in your GitHub repository with the ones in this folder (see "Updating GitHub").
2. In Render open your service > Environment and add:
   - `NODE_ENV` = `production`
   - `DIPLINK_PASSWORD` = a strong password (8+ characters)
3. Render redeploys by itself. If not, use Manual Deploy > Deploy latest commit.

## Updating GitHub
Upload and replace: `package.json`, `server.js`, `render.yaml`, `README.md`, `.env.example`, and everything in `lib/` and `public/`.
Then delete these old files from the repository (they are no longer used): `lib/otp.js`, `lib/portfolio.js`.

## Getting your statement
On MFCentral request a detailed Consolidated Account Statement (CAS) PDF for your PAN. The PDF is password protected. Upload it in DipLink under "Add or update your data" and enter that password.

## Good to know
- The statement reader was written for the standard CAMS/KFintech CAS layout. If your file shows "No mutual fund holdings were found", tell me and send the lines of text around one fund with personal details removed.
- NAVs are fetched from AMFI's public file and are as of the latest business day.
- Stocks and ETFs have no free official price feed, so enter and update their prices yourself.
- Data lives in the browser you used. A different browser or device starts empty, and clearing browser data deletes it.
- Render's free plan sleeps when idle. That is fine for personal use.
