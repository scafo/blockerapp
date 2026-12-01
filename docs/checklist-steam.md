# Steam checklist

Draft written on 29 November 2026. Goal: open the Steam "Coming Soon" page as early as possible so the timer and the
wishlists start while the web version goes live. Sizes and timing come from Steamworks docs unless marked "check".

## Timing rules (Steamworks)

- The Coming Soon page must be live at least 2 weeks before release.
- Ask for the page review at least 7 business days before you want it live.
- Release also needs a reviewed build. The "Release App" button launches it.
- Once the release date is within 14 days it cannot be changed without contacting Valve.
- Third-party guides mention a 21 to 30 day wait after paying the fee. Not in Valve docs. Check in Steamworks.

## 1. Only Nico can do (start today, they take days)

- [ ] Create the Steamworks partner account (identity, bank account, tax interview). Check which tax form applies to an
      Italian individual or company.
- [ ] Pay the Steam Direct fee, 100 USD per game. Recoupable (guides say after 1,000 USD in revenue, check).
- [ ] Decide the legal seller: you as a person or a company. It is hard to change later.
- [ ] Decide the Steam model: premium, or free with Steam-side purchases. Page can be drafted before this, price can be
      set later (check: price can change before release).

## 2. Graphic assets (all required unless marked)

| Asset | Size | Notes |
|---|---|---|
| Header capsule | 920 x 430 | Logo plus artwork only |
| Small capsule | 462 x 174 | Logo must nearly fill the image |
| Main capsule | 1232 x 706 | Top of the store home carousel |
| Vertical capsule | 748 x 896 | |
| Screenshots | 1920 x 1080 minimum, 16:9 | At least 5. Real in-game, no mockups |
| Page background | 1438 x 810 | Optional |
| Library capsule | 600 x 900 | Library assets, separate set |
| Library hero | 3840 x 1240 | Library assets, separate set |

Old sizes are no longer accepted (changed August 2024). Capsules must not carry review quotes, prices or sale text.
Source: Steamworks "Store Graphical Assets".

- [ ] Logo on transparent background, usable on all capsules.
- [ ] Capsules from the AI art pipeline (`concept-art/`), same style as the game.
- [ ] 5 or more screenshots at 1920 x 1080 from the real game (campaign, Base, Arsenal, battle, multiplayer).
- [ ] Trailer (not strictly required, but the page converts far worse without one). The unit videos can be the base.

## 3. Store page text

- [ ] Short description (one or two sentences, shown in search and capsules).
- [ ] Long description with the hook first: what the player does in the first minute.
- [ ] Genres and tags (tags drive discovery, pick the real ones).
- [ ] Languages supported (interface, audio, subtitles). Italian and English at least.
- [ ] System requirements (minimum and recommended).
- [ ] Price and regional pricing (can be left to default).
- [ ] Age rating questionnaire (IARC).
- [ ] Support email and website. Link to the Discord.
- [ ] Privacy policy URL. `docs/privacy.html` exists, it needs a public address.

## 4. AI content disclosure (Steamworks Content Survey)

Valve asks you to declare AI content in two groups. Part of the answer appears on the store page.

- Pre-generated: art, code, sound made with AI during development. The game's art falls here (FLUX, Z-Image, Gemini).
- Live-generated: anything the AI makes while the game runs. None planned.
- Valve compares the survey with the build and the store page, so describe it accurately.
- Backend tools used only behind the scenes (such as coding assistants) are reported as exempt by secondary sources.
  Check the wording in the survey itself.

- [ ] Fill the content survey honestly.
- [ ] Write one plain sentence for the store page about AI-made art.

## 5. Build

Steam does not host browser games. It needs a downloadable build. This part is from general knowledge, check it.

- [ ] A desktop wrapper of the game (Electron or Tauri) for Windows. Mac later if wanted.
- [ ] Decide what Steam players do about accounts and gems: separate Steam login, or link to the web account.
- [ ] If the Steam build sells anything inside the game, check Steam's rules on in-app purchases (Steam Wallet, 30%).
- [ ] Upload with SteamPipe. Test it on a clean machine.
- [ ] Optional: achievements, cloud save, Steam overlay through the Steamworks SDK.

## 6. Order of work

1. Today: Steamworks account, tax interview, pay the fee.
2. In parallel: logo, capsules, screenshots, short and long description, content survey.
3. Submit the store page for review (allow 7 business days).
4. Page live: Coming Soon. Add the "Wishlist on Steam" button in the web game, with the Steam page link.
5. Make the demo or the web version the way into the wishlist: a Discord post and an end-of-mission prompt.
6. Build the desktop wrapper while the wishlists grow. Submit the build for review.
7. Look at the Steamworks calendar for the next Next Fest (usually February, June, October) and decide if the page and
   a demo are ready for it.
8. Pick the release date after the page has been live 2 weeks or more and after the build is approved.

## Open questions for Nico

- Premium price or free on Steam?
- You or a company as the seller?
- Windows only at first, or Mac too?
