# Firestore Setup Guide

## 1. Create Firestore Database
Since you created a new Firebase project, you MUST manually enable the Firestore database in the Firebase Console.

1. Go to the [Firebase Console](https://console.firebase.google.com/).
2. Select your project: **vapt-copilot-7a67c**.
3. In the left sidebar, click **Build** -> **Firestore Database**.
4. Click **Create Database**.
5. **Security Rules**: Select "Start in **production mode**" (we already have rules in our code, but start with default secure ones). 
6. **Location**: Choose a location close to your users (e.g., `nam5 (us-central)`).
7. Click **Enable**.

## 2. Deploy Security Rules
Once the database is created, deploy the security rules included in your project:
1. Open a terminal in your project root.
2. Run: `firebase deploy --only firestore:rules`
(If you don't have the CLI, you can copy the rules from `firestore.rules` to the "Rules" tab in the Firebase Console).

## 3. Fix "Failed to obtain primary lease" Error
This error (`Failed to obtain primary lease for action 'Backfill Indexes'`) usually happens when:
- You have **multiple tabs** of the app open in development.
- The browser requires a "primary" tab to manage the local database cache.

**Solution:**
- Close all other tabs of your application.
- Hard refresh the current tab (Ctrl+F5).
- If the error persists, clear your browser's application data for localhost (F12 -> Application -> Storage -> Clear site data).

This is a local development quirk and rarely affects production users unless they open many tabs simultaneously (and even then, it just means only one tab controls the cache).
