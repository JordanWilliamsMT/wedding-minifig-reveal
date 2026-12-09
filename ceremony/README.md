# Ceremony music

A separate, installable, offline page at `/ceremony/` for the ceremony on Fri 11 Dec 2026. Roy holds a phone linked to the room speakers by Bluetooth and presses one of five big buttons. It does not touch the reveal app or its cache.

## The five buttons
1. **Being seated**: plays 4 songs in order, then stops.
2. **Bridesmaids walking**: one song, then stops.
3. **Leigh walking**: one song, then stops.
4. **Signing the register**: plays 3 songs in order, then stops.
5. **Exit**: one song, starting 0:40 in, fading in over 3 seconds.

Pressing another button crossfades (the old song fades out as the new one fades in, 3 seconds). Pressing the lit button again fades it out and starts nothing. A second tap within 0.8 seconds of a start is ignored, so a nervous double tap never stops the music. Nothing starts by itself apart from the next song in Being seated and Signing the register.

## Install on the iPhone
1. On Wi-Fi, open the link in **Safari**.
2. Share, then **Add to Home Screen**.
3. Open it from the **Home Screen icon** (not Safari). iOS keeps the Home Screen app's storage separate from Safari, so the music downloads after this step.
4. Wait for the line at the bottom to say **All 10 tracks ready offline** (about 61 MB). Until then buttons are greyed out. If it says "6 of 10 tracks ready", stay on Wi-Fi and reopen the app.

## Test before the day
1. With the app open and "All 10 tracks ready offline" showing, turn on airplane mode, then turn Bluetooth back on and pair the speaker.
2. Close the app fully and reopen it from the icon. Press every button; check the crossfades and that Exit starts at 0:40.
3. Test with the silent switch both ways (the music should play either way) and with the screen locking (see Auto-Lock below).

QA only: add `?test=1` to the address to expose `window.ceremony.state()` and `window.ceremony.skipToEnd(seconds)`, which jumps the playing song to a few seconds before its end (the `end` in `config.js`), so the fade into the next song can be heard. Nothing is exposed without the flag.

## On the day: a note for Roy
- Bluetooth on and the speaker paired; phone volume up (use the side buttons).
- Do Not Disturb on.
- Settings > Display & Brightness > Auto-Lock: **Never**.
- Keep the app open and on screen all the way through.
- Press each button at its moment (the grey text under each button says when). Press the lit one again to fade it out.
- Songs in Being seated and Signing the register fade into each other by themselves. If the register takes longer, press Being seated to play more.
- If a call or Siri stops the music, a message appears: tap anywhere to resume.

## Changing a song or wording
Edit `config.js` only (tracks, fades, start time, per-track level `gainDb` and `end`, wording). If you change an MP3, give the new file a new name. Bump `VERSION` in `config.js` after any change, then open the app online once so it updates.

## Deploying
The owner deploys: any static host with HTTPS, served at `/ceremony/`. The page is `noindex` and not linked from the reveal app, but the songs are reachable by anyone with the address.
