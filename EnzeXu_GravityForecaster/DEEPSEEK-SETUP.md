# DeepSeek API connector

The browser page calls a small local Node.js connector. The connector keeps your DeepSeek API key out of the HTML and validates the model's scenario before it reaches the map. Preset suggestion buttons continue to use the hand-authored scenarios; questions submitted in the text box use DeepSeek.

## Run it locally

1. Install Node.js 20 or newer.
2. Create an API key in the DeepSeek Open Platform and make sure the API account has billing balance/credits. A DeepSeek chat subscription is separate from API usage.
3. Open PowerShell in this folder and run:

   ```powershell
   $env:DEEPSEEK_API_KEY = Read-Host "Paste DeepSeek API key"
   node .\deepseek-server.mjs
   ```

   The key is held only in that terminal's environment and is not saved by the app. Keep that terminal running while using the page.

4. Open `alt history.html` in the browser. The map still needs an internet connection to load its libraries, boundaries, and tiles.

The API key is never sent to the browser. This connector binds to `127.0.0.1` and accepts local browser requests. For a public deployment, host the same endpoint as a server-side function, add per-user authentication and rate limits, and set an explicit allowed web origin; do not expose the key or use this local connector as a public service.

## Troubleshooting

- **DeepSeek connector isn't running**: start `deepseek-server.mjs` and leave its terminal open.
- **DeepSeek is not configured**: set `DEEPSEEK_API_KEY` in the same terminal before launching the server.
- **Rejected API key or account billing**: check the key and API account balance in DeepSeek Open Platform.
- **Could not validate DeepSeek's scenario**: retry the prompt; only validated fields and Civ VI palette fills are rendered.
