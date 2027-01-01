# AI Voice Studio for Electron

Run from the repository root. Install the isolated desktop dependency once with
`npm ci --prefix voice-desktop`. Use the normal local ChlatWork API and web
setup (`npm run dev:api` and `npm run dev` in separate terminals). Confirm your
trusted local app owns http://localhost:3001 before signing in or generating.

Open `npm run voice`, sign in to ChlatWork and close the window. The desktop
profile is separate from your browser. Repeat when the session expires.
Social login requires a configured provider that allows embedded browsers.

## Generate from Codex or a terminal

```sh
npm run voice -- generate narration.txt narration.wav Kore km
npm run voice -- generate english.txt english.wav Puck en
```

Supply only spoken words in UTF-8, up to 12,000 characters. The optional
voice and language default to Kore and km. The command sends the transcript
through the signed-in Studio API to Gemini and consumes normal quota.
It prints the new 24 kHz mono WAV path on success and refuses to overwrite
an existing file. Use the window for multi-actor editing and advanced controls.

## Build and install on macOS

Run `npm run voice:build:mac` on a Mac after installing the desktop dependency.
The DMG is in `.tmp/voice-mac/` for the installed Electron architecture.
Open it and drag ChlatWork Voice Studio into Applications. This local build
uses an ad hoc signature and has no Apple notarization.

The installed app connects to https://chlatwork.com/desktop/voice, a page with only the studio: no site header, navigation, footer or ads. Sign-in and sign-out happen inside that page.
It needs internet access and a deployed Studio API. Sign in inside the
installed app and close it before using the packaged CLI.

```sh
"/Applications/ChlatWork Voice Studio.app/Contents/MacOS/ChlatWorkVoice" generate narration.txt narration.wav Kore km
```

Pass `--local` to the installed executable for localhost development.
Use the same flag for login and generation. Hosted and local sessions are separate.
