# iOS App Store Pre-Submission Audit Report

Date: 13 December 2026. Static analysis of `ios/App` and `src/`. No code changed.

## Summary
- Framework detected: Capacitor 8 (`capacitor.config.ts`, `ios/App/App/`), plugins: `@capacitor/haptics` only.
- Issues found: 6 total (0 hard reject certain, 1 likely reject, 0 upload blocked, 2 resolution center, 3 warning).
- Estimated first-submission rejection risk: **Medium**. The game is bundled locally and plays offline, which is the
  main defence against 4.2. Login, purchases, feedback, clans and friends are already off in the native app, which removes
  the usual 4.8, 5.1.1(v) and 3.1.1 rejections.
- Top 3 priorities:
  1. Make the app feel native for 4.2 (haptics everywhere, offline first screen, no web-only cues).
  2. Fill App Privacy in App Store Connect to match PostHog, Sentry and GameAnalytics, which run inside the app.
  3. iPad: either ship real iPad screenshots or drop iPad support.

## Likely reject

### Issue 1: Web game in a wrapper (Minimum Functionality)
- Guideline: 4.2 / 4.2.2
- Severity: Likely reject (reviewer discretion)
- Evidence: Capacitor WebView with one native plugin (`package.json`: `@capacitor/haptics`). Same game is free at archeonwar.com.
- Why this matters: Apple rejects apps that are "a repackaged website". Games bundled locally (not loading a remote URL) usually
  pass, but a web game with no native features is the classic 4.2 target.
- Fix:
  1. Confirm `webDir: 'dist'` is bundled (it is) and nothing loads `server.url` (it does not). Say so in Review Notes:
     "The game runs fully offline from the app bundle; online multiplayer is optional."
  2. Use haptics on every conquest, battle and button (partly done).
  3. Add one or two native touches: Game Center leaderboard or achievements (`@capacitor-community/game-center` style
     plugin), local notifications for finished timers, or share sheet for the match result.
  4. Hide web-only cues in the app: links to TikTok and Instagram on the title screen are fine; nothing should mention the
     website version or browser.
- Source: https://developer.apple.com/app-store/review/guidelines/#minimum-functionality

## Resolution center risks

### Issue 2: App Privacy labels must match the analytics inside the app
- Guideline: 5.1.1 / 5.1.2 (App Privacy details)
- Severity: Resolution center
- Evidence: `src/analytics/analytics.ts` starts PostHog, Sentry and GameAnalytics with no native check;
  `ios/App/App/PrivacyInfo.xcprivacy` declares `NSPrivacyCollectedDataTypes` empty and `NSPrivacyTracking` false.
- Fix: in App Store Connect, App Privacy, declare "Data Not Linked to You": Usage Data (Product Interaction), Diagnostics
  (Crash Data, Performance Data), Identifiers (Device ID, if GameAnalytics stores one). Tracking: No. Optionally add the same
  types to `NSPrivacyCollectedDataTypes` so manifest and labels agree.
- Source: https://developer.apple.com/app-store/app-privacy-details/

### Issue 3: iPad support needs iPad screenshots and a working iPad layout
- Guideline: 2.3.3 / 2.1
- Severity: Resolution center
- Evidence: `TARGETED_DEVICE_FAMILY = "1,2"` in `ios/App/App.xcodeproj/project.pbxproj`; iPad orientations all enabled.
- Fix: either upload 13-inch iPad screenshots and test the layout on an iPad simulator, or set
  `TARGETED_DEVICE_FAMILY = 1` (iPhone only) before the first upload. iPhone only is the quicker path.

## Warnings & best practices

### Issue 4: Player names in multiplayer rooms (user-generated content)
- Guideline: 1.2
- Severity: Warning
- Evidence: multiplayer rooms show player-chosen names; no report or block option in the room.
- Fix: keep the name filter, and add a "Report player" option in the room or say in Review Notes that there is no chat.

### Issue 5: Rebuild the web bundle before archiving
- Guideline: 2.1
- Severity: Warning
- Evidence: `ios/App/App/public/` holds a build from before 12 December. Online features need the live Supabase config.
- Fix: `npm run build && npx cap sync ios`, then archive. Test multiplayer once on a device or simulator.

### Issue 6: Age rating questionnaire
- Guideline: 2.3.6
- Severity: Warning
- Fix: answer "Infrequent/Mild Cartoon or Fantasy Violence" and "Infrequent/Mild Realistic Violence" (war strategy, no gore).
  Expect 9+ or 12+.

## Passed checks
- Bundle id `com.ashenatlas.game`, display name Archeon, version 1.0 (1).
- App icon 1024x1024 with no alpha.
- `ITSAppUsesNonExemptEncryption = false`.
- `PrivacyInfo.xcprivacy` present, tracking false.
- No usage-description keys needed (no camera, location, microphone, photos, contacts, tracking).
- Login hidden in the app (`premiumOn` false when `isStoreApp`), so no Sign in with Apple (4.8) and no account deletion (5.1.1(v)) needed.
- No purchases in the app (Store tab, Gems and Crate hidden), so no IAP issues (3.1.1).
- Feedback form off in the app (`feedbackOn`), beta texts hidden (2.2).
- Privacy policy reachable: https://archeonwar.com/privacy (button in the app profile).
- No hardcoded secret keys in the app bundle (only the public Supabase anon key).

## Pre-submission checklist
- [x] No placeholder text, no beta labels
- [x] Bundle id and version set
- [x] Icon 1024 no alpha
- [x] Privacy manifest present
- [x] Encryption flag set
- [x] Privacy policy URL
- [x] No login, so no SIWA or deletion needed
- [x] No IAP
- [ ] Native features for 4.2 (Game Center or notifications)
- [ ] App Privacy labels filled to match analytics
- [ ] iPad screenshots or iPhone only
- [ ] Fresh web build synced before archive
- [ ] Age rating questionnaire
- [ ] Review Notes: offline single player, optional multiplayer, no account needed
