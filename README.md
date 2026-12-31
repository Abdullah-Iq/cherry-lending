# 🍒 Cherry: a community book lending library

Students buy books they read once, while others cannot afford the same titles. Cherry lets people lend the books they own: list a book, approve a request, agree on a meetup, hand it over, get it back, and review each other.

| Folder | What it is |
|---|---|
| `mobile/` | React Native Expo app. The same code gives the Android APK and the website. |
| `server/` | Node.js + Express API (Firebase Admin SDK) |
| `firebase/` | Firestore security rules, indexes and their tests |
| `docs/` | Project report, API documentation, Postman collection |

## 1. What you need
- Node.js 24.12 or newer
- Free accounts: [Firebase](https://console.firebase.google.com), [Cloudinary](https://cloudinary.com), [Expo](https://expo.dev), [Railway](https://railway.com), [Vercel](https://vercel.com)
- For payments: a [Paddle sandbox](https://sandbox-vendors.paddle.com/signup) account (sandbox keys only, never the live site)
- For maps: a free [Maps Demo Key](https://developers.google.com/maps/demo-key) (no card, 100 requests a day per API), or a [Google Cloud](https://console.cloud.google.com) project with billing enabled

The app works without Paddle, Cloudinary and Google Maps keys; only those features then say that they are not configured.

## 2. Firebase
1. Create a project. Add a **Web app** and copy its config values.
2. **Authentication > Sign-in method:** enable *Email/Password* and *Google*.
3. **Firestore Database:** create it in **production mode**.
4. **Project settings > Service accounts > Generate new private key.** Keep this file secret.
5. Publish the rules and indexes:
   ```
   cd firebase
   npm install
   npx firebase login
   npx firebase deploy --only firestore --project YOUR_PROJECT_ID
   ```
   Indexes need a few minutes to build. One of them is the **vector index** used by semantic search.

## 3. Server
```
cd server
npm install
copy .env.example .env
```
Fill in `.env`, then:
```
npm run seed
npm run dev
```
`npm run seed` creates the sample accounts and 18 books. On the first start the server downloads the search model (about 25 MB).

**Cloudinary:** in *Settings > Security*, allow delivery of PDF files, otherwise PDF attachments may not open.

## 4. App
```
cd mobile
npm install
copy .env.example .env
npx expo start --clear
```
Press `w` for the browser, or scan the QR code with Expo Go. On a real phone, set `EXPO_PUBLIC_API_URL` to your computer's Wi-Fi address, for example `http://192.168.1.5:4000`.

`mobile/app.json` contains the Expo `owner` and `projectId` of the original app. If you use another Expo account, remove both and run `eas init`.

## 5. Sample accounts
Created by `npm run seed`. All use the password that you put in `SEED_PASSWORD`. Give it to your instructor with your submission, not in this public file.

| Email | Role |
|---|---|
| admin@cherry.test | Administrator |
| librarian@cherry.test | Librarian (moderator) |
| ali@cherry.test, sara@cherry.test, bilal@cherry.test | Members |

To make your own account an admin: `npm run make-admin -- you@example.com`

## 6. Tests
```
cd server
npm test
cd ../firebase
npm run test:rules
npm run test:api
```
The last two start the Firebase emulators and need Java 21. They never touch your real project.

## 7. Deployment
**Live:** website https://cherry-lending-mobile.vercel.app, server https://cherry-lending-production.up.railway.app/health

**Server on Railway (no payment card needed for the trial):** create an empty service, set *Root Directory* to `/server`, connect this repository and add the variables from `server/.env.example` (not `PORT` or `SEED_PASSWORD`). Set `ALLOWED_ORIGINS` and `APP_URL` to your Vercel address and `SERVER_URL` to the Railway address. Generate a domain under *Settings > Networking* and give it the port shown in the log.

**Website on Vercel:** import the repository, root directory `mobile`. Build settings are in `mobile/vercel.json`. Add the variables from `mobile/.env.example`, with `EXPO_PUBLIC_API_URL` set to your Railway address. Then add your Vercel domain in *Firebase > Authentication > Settings > Authorized domains*.

**Android APK:**
```
npm install -g eas-cli
cd mobile
eas login
eas env:push preview --path .env
eas build -p android --profile preview
```
Your `.env` must contain the deployed **https** server address for this build: Android blocks plain http in installed apps.

**Google sign-in in the APK:** run `eas credentials`, copy the SHA-1 fingerprint, and add it in Firebase under *Project settings > Your apps > Android app* with the package name `com.cherry.lending`. Google sign-in does not work inside Expo Go.

**Paddle sandbox (payments):**
1. *Developer tools > Authentication*: create an API key with read and write for **Transactions** and **Adjustments**, and a client-side token. Put them in `PADDLE_API_KEY` and `PADDLE_CLIENT_TOKEN`.
2. *Checkout > Checkout settings*: set the **default payment link** to `https://YOUR-SERVER/pay`. Paddle creates no payments until this is set.
3. Recommended: *Developer tools > Notifications*: add `https://YOUR-SERVER/webhooks/paddle` for `transaction.completed` and `adjustment.updated`, and put its secret in `PADDLE_WEBHOOK_SECRET`.

Paddle cannot charge rupees, so test payments are in US dollars at the fixed rate `PKR_PER_USD`. Its smallest payment is $0.70; smaller loans are topped up. Test card: `4242 4242 4242 4242`, any future date, any CVC.

**Google Maps keys:** a Maps Demo Key can go in both `.env` files for testing. With a billing account, use two keys. Restrict the app key to *Maps JavaScript API* and your website address, and the server key to *Places API (New)* and *Geocoding API*. The map inside the APK runs in a web view, so a website-restricted key may be refused there; place search and directions still work.

## 8. Secrets
`.env` files are ignored by Git. Never commit the service account JSON, Cloudinary secret, or Paddle API key. If one leaks, replace it in that service's console at once.
