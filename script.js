"use strict";
/* ---------- Settings: all API URLs and keys live here ---------- */
const CONFIG = {
  GEO_URL: "https://geocoding-api.open-meteo.com/v1/search",
  FORECAST_URL: "https://api.open-meteo.com/v1/forecast",
  STORE_CITY: "skyline-last-city",
  STORE_UNIT: "skyline-unit",
  DEBOUNCE_MS: 400,
  MIN_SUGGEST: 2
};

/* ---------- Weather codes -> label, icon, page theme ---------- */
const CODES = {};
function addCodes(list, label, icon, theme) { list.forEach(c => CODES[c] = { label, icon, theme }); }
addCodes([0], "Clear", "clear", "clear");
addCodes([1], "Mostly clear", "partly", "clear");
addCodes([2], "Partly cloudy", "partly", "cloud");
addCodes([3], "Cloudy", "cloud", "cloud");
addCodes([45, 48], "Fog", "fog", "fog");
addCodes([51, 53, 55, 56, 57], "Drizzle", "rain", "rain");
addCodes([61, 63, 65, 66, 67], "Rain", "rain", "rain");
addCodes([80, 81, 82], "Rain showers", "rain", "rain");
addCodes([71, 73, 75, 77, 85, 86], "Snow", "snow", "snow");
addCodes([95, 96, 99], "Thunderstorm", "storm", "storm");
const UNKNOWN = { label: "Unknown", icon: "cloud", theme: "cloud" };

/* ---------- Inline SVG icons (drawn in code, no image files) ---------- */
const P = {
  sun: '<circle cx="32" cy="32" r="12" fill="#ffd34d"/><g stroke="#ffd34d" stroke-width="4" stroke-linecap="round"><path d="M32 7v8M32 49v8M7 32h8M49 32h8M14 14l5.6 5.6M44.4 44.4L50 50M14 50l5.6-5.6M44.4 19.6L50 14"/></g>',
  moon: '<path d="M40 10a21 21 0 1 0 14 36A17 17 0 0 1 40 10z" fill="#f3e6a8"/>',
  cloud: '<path d="M18 48a10 10 0 0 1-1-20 14 14 0 0 1 27 3 9.5 9.5 0 0 1-1 17z" fill="#eef3fa"/>',
  small: '<path d="M20 50a9 9 0 0 1-1-18 12 12 0 0 1 23 3 8 8 0 0 1-1 15z" fill="#eef3fa"/>',
  drops: '<g stroke="#5bb8ff" stroke-width="4" stroke-linecap="round"><path d="M22 54l-3 6M33 54l-3 6M44 54l-3 6"/></g>',
  flakes: '<g fill="#fff"><circle cx="22" cy="57" r="2.6"/><circle cx="33" cy="60" r="2.6"/><circle cx="44" cy="57" r="2.6"/></g>',
  bolt: '<path d="M35 44l-8 12h7l-3 8 11-14h-7z" fill="#ffd34d"/>',
  fog: '<g stroke="#e3e9f0" stroke-width="4" stroke-linecap="round"><path d="M12 28h40M8 38h44M16 48h36"/></g>'
};
function iconSVG(kind, isDay) {
  const sunOrMoon = isDay ? P.sun : P.moon;
  let body;
  switch (kind) {
    case "clear": body = sunOrMoon; break;
    case "partly": body = '<g transform="translate(-6 -8) scale(.8)">' + sunOrMoon + '</g>' + '<g transform="translate(8 6)">' + P.small + '</g>'; break;
    case "rain": body = '<g transform="translate(0 -6)">' + P.cloud + '</g>' + P.drops; break;
    case "snow": body = '<g transform="translate(0 -6)">' + P.cloud + '</g>' + P.flakes; break;
    case "storm": body = '<g transform="translate(0 -8)">' + P.cloud + '</g>' + P.bolt; break;
    case "fog": body = P.fog; break;
    default: body = P.cloud;
  }
  return '<svg viewBox="0 0 64 64" role="img" aria-hidden="true">' + body + '</svg>';
}

/* ---------- Helpers ---------- */
const $ = id => document.getElementById(id);
const els = {
  form: $("form"), city: $("city"), go: $("go"), locate: $("locate"), status: $("status"),
  suggest: $("suggest"), dash: $("dashboard"), unit: $("unit")
};
let unit = safeGet(CONFIG.STORE_UNIT) === "F" ? "F" : "C";
let current = null;       // last loaded { place, weather }
let busy = false;

function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked: ignore */ } }
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;   // textContent keeps user text safe
  return n;
}
function convert(c) { return Math.round(unit === "F" ? c * 9 / 5 + 32 : c); }
function setStatus(msg, type) {
  els.status.textContent = msg;
  els.status.className = "status" + (type ? " " + type : "");
}
function debounce(fn, ms) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

/* ---------- Data layer ---------- */
async function getJSON(url, failMessage) {
  let res;
  try { res = await fetch(url); }
  catch (e) { throw new Error("Network problem. Check your internet connection and try again."); }
  if (!res.ok) throw new Error(failMessage);       // always check response.ok first
  return res.json();
}
async function searchCities(name, count) {
  const url = CONFIG.GEO_URL + "?count=" + count + "&language=en&name=" + encodeURIComponent(name);
  const data = await getJSON(url, "The search service is not responding.");
  return (data.results || []).map(c => ({
    name: c.name, country: c.country || "", region: c.admin1 || "", lat: c.latitude, lon: c.longitude
  }));
}
async function findCity(name) {
  const list = await searchCities(name, 1);
  if (!list.length) throw new Error("City not found. Check the spelling or try a nearby city.");
  return list[0];
}
async function getWeather(lat, lon) {
  const url = CONFIG.FORECAST_URL + "?latitude=" + lat + "&longitude=" + lon +
    "&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=5&timezone=auto";
  return getJSON(url, "Could not load the forecast. Please try again in a moment.");
}

/* ---------- Rendering ---------- */
function render() {
  if (!current) return;
  const { place, weather: w } = current;
  const cur = w.current, info = CODES[cur.weather_code] || UNKNOWN, isDay = cur.is_day === 1;

  document.body.dataset.theme = info.theme === "clear" ? (isDay ? "clear-day" : "clear-night") : info.theme;
  $("place").textContent = place.name + (place.country ? ", " + place.country : "");
  $("date").textContent = new Date(cur.time).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  $("now-icon").innerHTML = iconSVG(info.icon, isDay);
  $("temp").textContent = convert(cur.temperature_2m);
  $("temp-unit").textContent = "°" + unit;
  $("label").textContent = info.label;
  $("feels").textContent = convert(cur.apparent_temperature) + "°";
  $("humidity").textContent = cur.relative_humidity_2m + "%";
  $("wind").textContent = Math.round(cur.wind_speed_10m) + " km/h";

  const d = w.daily, box = $("forecast");
  box.replaceChildren();
  const lo = Math.min(...d.temperature_2m_min), hi = Math.max(...d.temperature_2m_max), span = (hi - lo) || 1;
  d.time.forEach((day, i) => {
    const di = CODES[d.weather_code[i]] || UNKNOWN;
    const date = new Date(day + "T12:00:00");
    const card = el("article", "day");
    const head = el("div");
    head.append(el("div", "d", i === 0 ? "Today" : date.toLocaleDateString(undefined, { weekday: "short" })),
                el("div", "dd", date.toLocaleDateString(undefined, { day: "numeric", month: "short" })));
    const ic = el("div"); ic.innerHTML = iconSVG(di.icon, true);
    const range = el("div", "range"), bar = el("i");
    bar.style.left = ((d.temperature_2m_min[i] - lo) / span * 100) + "%";
    bar.style.right = (100 - (d.temperature_2m_max[i] - lo) / span * 100) + "%";
    range.append(bar);
    const hl = el("div", "hl");
    hl.append(el("span", "", convert(d.temperature_2m_max[i]) + "°"), el("span", "", convert(d.temperature_2m_min[i]) + "°"));
    card.append(head, ic, el("div", "l", di.label), range, hl);
    box.append(card);
  });
  els.dash.hidden = false;
  els.unit.textContent = "°" + unit;
}

/* ---------- Loading flow ---------- */
function setBusy(on) { busy = on; els.go.disabled = on; els.locate.disabled = on; els.go.textContent = on ? "Loading" : "Search"; }

async function loadPlace(place) {
  if (busy) return;
  hideSuggestions();
  setBusy(true); setStatus("Loading weather for " + place.name + "...", "loading");
  try {
    const weather = await getWeather(place.lat, place.lon);
    current = { place, weather };
    render();
    setStatus("Updated just now for " + place.name + (place.region ? ", " + place.region : "") + ".");
    safeSet(CONFIG.STORE_CITY, JSON.stringify(place));
  } catch (err) {
    setStatus(err.message, "error");
  } finally { setBusy(false); }
}

async function searchByName(name) {
  if (busy) return;
  setBusy(true); setStatus("Looking up " + name + "...", "loading");
  try {
    const place = await findCity(name);
    setBusy(false);
    await loadPlace(place);
  } catch (err) {
    setStatus(err.message, "error"); setBusy(false);
  }
}

/* ---------- Input validation ---------- */
function validate(v) {
  if (!v) return "Type a city name to search.";
  if (v.length < 2) return "Enter at least 2 letters.";
  if (!/^[\p{L}\p{M}\s.,'’-]+$/u.test(v)) return "City names can only use letters, spaces and . , ' -";
  return "";
}
els.form.addEventListener("submit", e => {
  e.preventDefault();
  const name = els.city.value.trim(), problem = validate(name);
  if (problem) { setStatus(problem, "error"); els.city.focus(); return; }
  searchByName(name);
});

/* ---------- Suggestions (debounced so we do not call the API on every key press) ---------- */
let suggestToken = 0;
function hideSuggestions() { els.suggest.hidden = true; els.suggest.replaceChildren(); }
const fetchSuggestions = debounce(async () => {
  const q = els.city.value.trim(), token = ++suggestToken;
  if (q.length < CONFIG.MIN_SUGGEST || validate(q)) { hideSuggestions(); return; }
  try {
    const list = await searchCities(q, 5);
    if (token !== suggestToken) return;            // ignore outdated replies
    els.suggest.replaceChildren();
    list.forEach(p => {
      const li = el("li"), b = el("button", "", p.name + " ");
      b.type = "button"; b.setAttribute("role", "option");
      b.append(el("small", "", [p.region, p.country].filter(Boolean).join(", ")));
      b.addEventListener("click", () => { els.city.value = p.name; loadPlace(p); });
      li.append(b); els.suggest.append(li);
    });
    els.suggest.hidden = !list.length;
  } catch (e) { hideSuggestions(); }               // suggestions are optional: fail quietly
}, CONFIG.DEBOUNCE_MS);
els.city.addEventListener("input", fetchSuggestions);
document.addEventListener("click", e => { if (!els.form.contains(e.target)) hideSuggestions(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") hideSuggestions(); });

/* ---------- Unit toggle & geolocation ---------- */
els.unit.addEventListener("click", () => {
  unit = unit === "C" ? "F" : "C"; safeSet(CONFIG.STORE_UNIT, unit);
  els.unit.textContent = "°" + unit; render();
});
els.locate.addEventListener("click", () => {
  if (!navigator.geolocation) { setStatus("Your browser does not support location.", "error"); return; }
  setStatus("Finding your location...", "loading");
  navigator.geolocation.getCurrentPosition(
    pos => loadPlace({ name: "Your location", country: "", region: "", lat: pos.coords.latitude, lon: pos.coords.longitude }),
    () => setStatus("Location permission was denied. Search for a city instead.", "error"),
    { timeout: 10000 });
});

/* ---------- Start: remember the last city ---------- */
els.unit.textContent = "°" + unit;
(function init() {
  const saved = safeGet(CONFIG.STORE_CITY);
  if (!saved) return;
  try {
    const p = JSON.parse(saved);
    if (p && typeof p.lat === "number" && typeof p.lon === "number") { els.city.value = p.name; loadPlace(p); }
  } catch (e) { /* ignore corrupted data */ }
})();
