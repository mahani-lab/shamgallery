<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/6bc512a4-61f9-4986-b643-85bc87bb77b5

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Production security setup

- Install dependencies with `npm install` (the server uses `sharp` for image validation).
- Set a unique `ADMIN_PASSCODE` (at least 14 characters recommended) and `ADMIN_PHONE` in the hosting provider's environment settings before the first production start.
- The previous demo passwords are revoked. If you have an older data directory, set `ADMIN_PASSCODE` before deploying or the primary admin account will not be able to sign in.
- Start the production server with `npm start`; this runs `tsx server.ts --production`.
- Use persistent storage or a configured MySQL database for production data.
