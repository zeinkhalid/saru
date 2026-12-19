# Koda API Proxy (Vercel)

This tiny serverless backend sits between the **Koda** desktop app and Google's Gemini API so your users **never** need to enter a Gemini API key, while your `GEMINI_API_KEY` stays safely hidden on Vercel.

## Deploy in 3 Steps (Free Tier)

1. Install Vercel CLI (if you haven't already) and deploy from this folder:
   ```powershell
   cd koda-api
   npx vercel
   ```
2. Add your secret Gemini API key in Vercel:
   ```powershell
   npx vercel env add GEMINI_API_KEY
   ```
   *(Paste your key from https://aistudio.google.com/apikey, then run `npx vercel --prod`.)*
3. Copy your deployed endpoint URL (e.g. `https://koda-api.vercel.app/api/chat`) and set `DEFAULT_PROXY_URL` in `electron/services/storage.ts` (or paste it in **Koda → Settings → Koda Proxy Server**).

Every user who installs Koda will then have instant, zero-setup Gemini AI!
