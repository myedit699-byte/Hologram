# JX: Your World. Your Command.

## Put it on your Android phone (GitHub Pages, free HTTPS)
Updating? Upload the new files over the old ones, commit, wait a minute, then reopen JX twice.

1. Unzip JX.zip on your phone.
2. On github.com create a new public repository named `jx`.
3. Add file > Upload files > select ALL the files (index.html must be at the top level) > Commit.
4. Settings > Pages > Deploy from a branch > `main` / root > Save.
5. After a minute or two, open `https://YOURNAME.github.io/jx/` in Chrome.

## True full screen
Chrome menu (⋮) > Add to Home screen > Install. Launch JX from the new icon.
Inside a normal Chrome tab, the app goes full screen when you tap INITIALIZE; the ⛶ button toggles it.

## Landscape
JX locks to landscape in full screen. If you installed an earlier version, remove the old home-screen icon and install again.
Settings > Lock landscape turns this off.

## First run
Needs internet to download the MediaPipe hand model. Allow camera and microphone.
Prop the phone up, hold your hand 30-60 cm from the camera in good light.

## Gestures
Open palm (hold): summon. Fist (hold): dismiss/home. Index: cursor. Pinch and release: select; pinch-drag: scroll or move sliders.
Two fingers: control center. Thumbs up: confirm. Quick open-hand swipe: previous/next module.

## Voice examples
"JX, activate" · "JX, open dashboard" · "JX, activate camera" · "JX, show system status" ·
"JX, open calculator" · "JX, show weather" · "JX, summon assistant" · "JX, deactivate hologram"

## Browser limits
- Android Chrome speech recognition needs internet and may beep each time it restarts.
- A pinch cannot trigger full screen or the file picker; Chrome requires a real touch.
- Free RAM, CPU temperature and control of other apps are not available to web pages.
- Opening index.html straight from Files will not give reliable camera access; use HTTPS or localhost.

## Optional AI conversation
Deploy `ai-worker.js` as a Cloudflare Worker, add the secret `ANTHROPIC_API_KEY` and variable
`ALLOWED_ORIGIN`, then paste the Worker URL in JX Settings. API use is billed. Never put a key in these web files.
When you update files later, raise the `jx-v2` number in sw.js.
