# Skyline: Live Weather Dashboard

Project 04, Fullstack Web Development (InternCircle).
Search a city and see live conditions plus a 5-day forecast. Uses the free [Open-Meteo](https://open-meteo.com/) Geocoding and Forecast APIs (no API key).

**Live app:** `https://YOUR-USERNAME.github.io/weather-dashboard/`

## Features
- `fetch` with `async/await`, split into `findCity()` and `getWeather()`
- Dynamic DOM rendering with `textContent` (user text is never inserted as HTML)
- Input validation, debounced city suggestions, loading / empty / error / success states
- Button disabled while loading
- Last city remembered with `localStorage`
- °C / °F switch, "use my location", page colours change with the weather
- Weather icons drawn as inline SVG; responsive down to phones

## Files
| File | Purpose |
|---|---|
| `index.html` | Page structure (left empty for JavaScript to fill) |
| `style.css` | Weather themes and responsive layout |
| `script.js` | API calls, validation, states and rendering |

## How errors are handled
1. Empty or invalid input shows a message before any request is made.
2. Every `fetch` result is checked with `response.ok` before reading JSON.
3. No geocoding results throws "City not found", shown in the status area.
4. If `fetch` itself fails (offline), a "Network problem" message is shown.
5. All API errors are caught in `try/catch`; the button is re-enabled in `finally`.
6. Suggestions fail quietly, and stale suggestion replies are ignored.

## Run locally
Open the folder in VS Code and start **Live Server** on `index.html`.

## Publish on GitHub Pages
1. Create a new repository and upload `index.html`, `style.css`, `script.js`, `README.md`.
2. Go to **Settings > Pages**, choose branch `main` and folder `/ (root)`, then Save.
3. After about a minute your site is live at the link above.
