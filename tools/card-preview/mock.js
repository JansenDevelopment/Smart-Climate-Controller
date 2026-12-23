// Mock Home Assistant frontend for previewing the Smart Climate cards without HA.
// Used by index.html; scenarios are picked with ?scenario=<name>.

export const ENTITY = "climate.smart_climate";

const SCHEDULE = {
  mode: "daily",
  daily: [
    { time: "06:30", temp: 20, cool_temp: 24 },
    { time: "09:00", temp: 18, cool_temp: 25 },
    { time: "17:00", temp: 21, cool_temp: 25 },
    { time: "22:30", temp: 17, cool_temp: 26 },
  ],
};

const DEVICES = [
  { entity_id: "climate.airco", role: "both", tier: "primary", park: "fan_only" },
  { entity_id: "climate.cv", role: "heat", tier: "support", park: "off" },
];

const AIRCO = "climate.airco";
const CV = "climate.cv";

/** ISO time `n` minutes from now (the harness clock is fixed by shoot.mjs, so this is stable). */
const inMin = (n) => new Date(Date.now() + n * 60000).toISOString();

/** ISO time of the next 10:00 (local), like the backend's "until morning". */
function nextMorning() {
  const d = new Date();
  d.setHours(10, 0, 0, 0);
  if (d <= new Date()) d.setDate(d.getDate() + 1);
  return d.toISOString();
}

/**
 * `device_modes` attribute: everything auto unless overridden, e.g.
 * { [CV]: { mode: "off", until, source: "pause" } }. `source` is user | pause | external.
 */
function modes(over = {}) {
  const out = {};
  for (const d of DEVICES) out[d.entity_id] = { mode: "auto", until: null, source: null };
  for (const [id, m] of Object.entries(over)) out[id] = { source: "user", ...m };
  return out;
}

/** `support_paused_until` as the backend derives it from the support devices' modes. */
function pausedUntil(deviceModes) {
  const ends = DEVICES.filter((d) => d.tier === "support")
    .map((d) => deviceModes[d.entity_id])
    .filter((m) => m && m.mode === "off")
    .map((m) => m.until ?? "");
  if (!ends.length) return null;
  const timed = ends.filter(Boolean);
  return timed.length === ends.length ? timed.sort()[0] : "";
}

/**
 * `support_pause_kind` as the backend derives it: the kind of the last pause when every
 * switched-off support device was set by the pause buttons, else null (user choice).
 */
function pauseKindOf(deviceModes, kind) {
  const off = DEVICES.filter((d) => d.tier === "support")
    .map((d) => deviceModes[d.entity_id])
    .filter((m) => m && m.mode === "off");
  return off.length && off.every((m) => m.source === "pause") ? kind : null;
}

/** Attributes of a modern backend; scenarios override parts of it. */
function base(over = {}) {
  return {
    friendly_name: "Woonkamer",
    hvac_modes: ["off", "heat", "cool", "auto"],
    hvac_action: "idle",
    current_temperature: 21.2,
    temperature: 20,
    mode: "auto",
    presence: "home",
    remaining_minutes: 0,
    interruptible: true,
    override_temperature: 21,
    away_delay_seconds_remaining: 0,
    wrapped_climate: "climate.airco",
    auto_temperature: 20,
    away_temperature: 15,
    cool_away_temperature: 28,
    away_delay_minutes: 5,
    default_override_mode: "timer",
    default_override_duration: 30,
    heat_target: 20,
    cool_limit: 25,
    intent: "idle",
    devices: DEVICES,
    schedule: SCHEDULE,
    cooling_mode: "auto",
    cooling_allowed: false,
    support_enabled: true,
    support_active: false,
    support_delta: 1.5,
    device_modes: modes(),
    support_paused_until: null,
    support_pause_kind: null,
    warm_up: false,
    fan_modes: ["auto", "low", "medium", "high"],
    fan_mode: "auto",
    room_temperature_source: { kind: "mean", entity: null },
    external_takeover: true,
    warm_threshold: 22,
    hard_ceiling: 26,
    forecast_high_today: 19,
    forecast_high_tomorrow: 17,
    outdoor_max_24h: 16.5,
    weather_entity: "weather.home",
    outdoor_sensor: null,
    ...over,
  };
}

const SCENARIOS = {
  // Autumn afternoon: warm room after the sun, nothing runs, cooling not allowed.
  "autumn-idle": {
    state: "auto",
    attrs: base({ room_temperature_source: { kind: "sensor", entity: "sensor.woonkamer_temperatuur" } }),
    airco: "off",
    cv: "off",
  },
  // Cold winter evening: airco and CV both heating, someone is about to leave.
  "winter-heat": {
    state: "auto",
    airco: "heat",
    cv: "heat",
    attrs: base({
      current_temperature: 17.8,
      temperature: 20,
      hvac_action: "heating",
      intent: "heat",
      support_active: true,
      forecast_high_today: 3,
      forecast_high_tomorrow: 5.5,
      outdoor_max_24h: 4.2,
      away_delay_seconds_remaining: 252,
    }),
  },
  // Hot summer day: cooling allowed because of the warm period.
  "summer-cool": {
    state: "auto",
    airco: "cool",
    cv: "off",
    attrs: base({
      current_temperature: 25.3,
      temperature: 25,
      hvac_action: "cooling",
      intent: "cool",
      cooling_allowed: true,
      room_temperature_source: { kind: "primary", entity: "climate.airco" },
      forecast_high_today: 29,
      forecast_high_tomorrow: 31,
      outdoor_max_24h: 27.4,
    }),
  },
  // Summer, cooling forced on by the user.
  "summer-on": {
    state: "auto",
    airco: "cool",
    cv: "off",
    attrs: base({
      current_temperature: 24.8,
      temperature: 25,
      hvac_action: "cooling",
      intent: "cool",
      cooling_mode: "on",
      cooling_allowed: true,
      forecast_high_today: 28,
      forecast_high_tomorrow: null,
      outdoor_max_24h: null,
    }),
  },
  // Room above the hard ceiling in a cold period.
  "ceiling-cool": {
    state: "auto",
    airco: "cool",
    cv: "off",
    attrs: base({
      current_temperature: 26.4,
      temperature: 25,
      hvac_action: "cooling",
      intent: "cool",
      cooling_allowed: true,
      forecast_high_today: 18,
      forecast_high_tomorrow: 16,
      outdoor_max_24h: 15,
    }),
  },
  // Coordinator switched off.
  off: {
    state: "off",
    airco: "off",
    cv: "off",
    attrs: base({ hvac_action: "off", intent: "off", cooling_allowed: false }),
  },
  // Override until the next schedule time.
  "override-next": {
    state: "auto",
    airco: "heat",
    cv: "off",
    attrs: base({
      current_temperature: 19.6,
      temperature: 22.5,
      hvac_action: "heating",
      intent: "heat",
      mode: "override_next_node",
      override_temperature: 22.5,
    }),
  },
  // Away for days, house at 11: "Opwarmen" runs, airco and CV heat together.
  "warm-up-away": {
    state: "auto",
    airco: "heat",
    cv: "heat",
    attrs: base({
      current_temperature: 11.4,
      temperature: 21,
      hvac_action: "heating",
      intent: "heat",
      presence: "away",
      mode: "override_infinity",
      override_temperature: 21,
      warm_up: true,
      support_active: true,
      support_boost_until: "2026-10-01T23:30:00+02:00",
      eta_minutes: 190,
    }),
  },
  // "Opwarmen" reached its target: the CV left, the temperature holds until someone is home.
  "warm-up-holding": {
    state: "auto",
    airco: "heat",
    cv: "off",
    attrs: base({
      current_temperature: 21.1,
      temperature: 21,
      hvac_action: "idle",
      intent: "idle",
      presence: "away",
      mode: "override_infinity",
      override_temperature: 21,
      warm_up: true,
    }),
  },
  // Away and cold, nothing asked yet: the "Opwarmen" button is the first thing to tap.
  "away-cold": {
    state: "auto",
    airco: "off",
    cv: "off",
    attrs: base({ current_temperature: 11.4, temperature: 15, heat_target: 15, presence: "away" }),
  },
  "override-timer": {
    state: "auto",
    airco: "heat",
    cv: "off",
    attrs: base({
      current_temperature: 20.1,
      temperature: 22,
      hvac_action: "heating",
      intent: "heat",
      mode: "override_timer",
      override_temperature: 22,
      remaining_minutes: 84,
    }),
  },
  "override-infinity": {
    state: "auto",
    airco: "heat",
    cv: "off",
    attrs: base({
      temperature: 23,
      hvac_action: "heating",
      intent: "heat",
      mode: "override_infinity",
      override_temperature: 23,
    }),
  },
  // Winter evening, CV switched off until tomorrow 10:00 ("Geen CV tot morgenochtend").
  "cv-paused-morning": (() => {
    const dm = modes({ [CV]: { mode: "off", until: nextMorning(), source: "pause" } });
    return {
      state: "auto",
      airco: "heat",
      cv: "off",
      attrs: base({
        current_temperature: 18.4,
        hvac_action: "heating",
        intent: "heat",
        device_modes: dm,
        support_paused_until: pausedUntil(dm),
        support_pause_kind: pauseKindOf(dm, "until_morning"),
        forecast_high_today: 4,
        forecast_high_tomorrow: 6,
        outdoor_max_24h: 5,
      }),
    };
  })(),
  // "Ik ga zo weg": CV paused for another 40 minutes.
  "leaving-soon": (() => {
    const dm = modes({ [CV]: { mode: "off", until: inMin(40), source: "pause" } });
    return {
      state: "auto",
      airco: "heat",
      cv: "off",
      attrs: base({
        current_temperature: 18.9,
        hvac_action: "heating",
        intent: "heat",
        device_modes: dm,
        support_paused_until: pausedUntil(dm),
        support_pause_kind: pauseKindOf(dm, "minutes"),
        forecast_high_today: 4,
        forecast_high_tomorrow: 6,
        outdoor_max_24h: 5,
      }),
    };
  })(),
  // The airco is operated by hand for 25 more minutes; the CV carries the heating.
  "airco-manual": (() => {
    const dm = modes({ [AIRCO]: { mode: "manual", until: inMin(25) } });
    return {
      state: "auto",
      airco: "heat",
      cv: "heat",
      attrs: base({
        current_temperature: 18.1,
        hvac_action: "heating",
        intent: "heat",
        support_active: true,
        device_modes: dm,
        support_paused_until: pausedUntil(dm),
        forecast_high_today: 4,
        forecast_high_tomorrow: 6,
        outdoor_max_24h: 5,
      }),
    };
  })(),
  // Both actuators on hand-operation, permanently / until 10:00.
  "all-manual": (() => {
    const dm = modes({
      [AIRCO]: { mode: "manual", until: null },
      [CV]: { mode: "manual", until: nextMorning() },
    });
    return {
      state: "auto",
      airco: "heat",
      cv: "off",
      attrs: base({
        current_temperature: 18.1,
        hvac_action: "heating",
        intent: "heat",
        device_modes: dm,
        support_paused_until: pausedUntil(dm),
      }),
    };
  })(),
  // The CV is off with no end: the pause has no time ("tot je hem weer aanzet").
  "cv-off-forever": (() => {
    const dm = modes({ [CV]: { mode: "off", until: null } });
    return {
      state: "auto",
      airco: "off",
      cv: "off",
      attrs: base({ device_modes: dm, support_paused_until: pausedUntil(dm) }),
    };
  })(),
  // "Geen CV tot 10:00" set this morning: it ends in 90 min, which the old heuristic took for "leaving soon".
  "cv-paused-morning-short": (() => {
    const dm = modes({ [CV]: { mode: "off", until: inMin(90), source: "pause" } });
    return {
      state: "auto",
      airco: "heat",
      cv: "off",
      attrs: base({
        current_temperature: 18.7,
        hvac_action: "heating",
        intent: "heat",
        device_modes: dm,
        support_paused_until: pausedUntil(dm),
        support_pause_kind: pauseKindOf(dm, "until_morning"),
      }),
    };
  })(),
  // Pause without an end: the CV stays off until the user resumes it.
  "pause-open": (() => {
    const dm = modes({ [CV]: { mode: "off", until: null, source: "pause" } });
    return {
      state: "auto",
      airco: "heat",
      cv: "off",
      attrs: base({
        current_temperature: 18.7,
        hvac_action: "heating",
        intent: "heat",
        device_modes: dm,
        support_paused_until: pausedUntil(dm),
        support_pause_kind: pauseKindOf(dm, "open"),
      }),
    };
  })(),
  // The airco was operated with its remote: automatically on Manual, no end.
  "airco-external": (() => {
    const dm = modes({ [AIRCO]: { mode: "manual", until: null, source: "external" } });
    return {
      state: "auto",
      airco: "heat",
      cv: "heat",
      attrs: base({
        current_temperature: 18.1,
        hvac_action: "heating",
        intent: "heat",
        support_active: true,
        device_modes: dm,
        support_paused_until: pausedUntil(dm),
        support_pause_kind: pauseKindOf(dm, null),
        forecast_high_today: 4,
        forecast_high_tomorrow: 6,
        outdoor_max_24h: 5,
      }),
    };
  })(),
  // The airco is unreachable while the room wants heat.
  "airco-unavailable": {
    state: "auto",
    airco: "unavailable",
    cv: "off",
    attrs: base({ current_temperature: 17.9, hvac_action: "heating", intent: "heat" }),
  },
  // Both devices unreachable.
  "all-unavailable": {
    state: "auto",
    airco: "unavailable",
    cv: "unavailable",
    attrs: base({ current_temperature: 17.9, hvac_action: "heating", intent: "heat" }),
  },
  // The configured entity does not exist.
  "entity-missing": { state: "auto", airco: "off", cv: "off", missing: true, attrs: base() },
  // Old backend that has the pause but not support_pause_kind / source: the duration heuristic decides.
  "old-backend-pause": (() => {
    const dm = modes({ [CV]: { mode: "off", until: inMin(40) } });
    for (const m of Object.values(dm)) delete m.source;
    const a = base({
      current_temperature: 18.9,
      hvac_action: "heating",
      intent: "heat",
      device_modes: dm,
      support_paused_until: pausedUntil(dm),
    });
    delete a.support_pause_kind;
    delete a.room_temperature_source;
    delete a.external_takeover;
    return { state: "auto", airco: "heat", cv: "off", attrs: a };
  })(),
  // Backend with `devices` but from before the per-device modes: attributes missing.
  "old-backend-devices": {
    state: "auto",
    airco: "heat",
    cv: "heat",
    attrs: (() => {
      const a = base({
        current_temperature: 18.1,
        hvac_action: "heating",
        intent: "heat",
        support_active: true,
      });
      delete a.device_modes;
      delete a.support_paused_until;
      delete a.support_pause_kind;
      delete a.room_temperature_source;
      delete a.external_takeover;
      return a;
    })(),
  },
  // Backend from before this feature branch: none of the new attributes.
  "old-backend": {
    state: "heat",
    airco: "heat",
    cv: null,
    attrs: (() => {
      const a = base({ current_temperature: 19.5, hvac_action: "heating" });
      for (const k of [
        "schedule", "cooling_mode", "cooling_allowed", "support_enabled", "support_active",
        "support_delta", "warm_threshold", "hard_ceiling", "forecast_high_today",
        "forecast_high_tomorrow", "outdoor_max_24h", "weather_entity", "outdoor_sensor",
        "devices", "intent", "heat_target", "cool_limit", "device_modes", "support_paused_until",
        "support_pause_kind", "room_temperature_source", "external_takeover",
      ]) delete a[k];
      return a;
    })(),
  },
  // New backend, but no schedule has ever been saved: attribute is present and null.
  "schedule-null": { state: "auto", airco: "off", cv: "off", attrs: base({ schedule: null }) },
  // Week schedule (5/2) with support disabled and no cooling data.
  "schedule-52": {
    state: "auto",
    airco: "heat",
    cv: "off",
    attrs: base({
      schedule: {
        mode: "5/2",
        weekday: SCHEDULE.daily,
        weekend: [{ time: "08:30", temp: 20.5, cool_temp: 25 }, { time: "23:00", temp: 17, cool_temp: 26 }],
      },
      support_enabled: false,
      cooling_mode: "off",
      cooling_allowed: false,
      forecast_high_today: null,
      forecast_high_tomorrow: null,
      outdoor_max_24h: null,
    }),
  },
};

export const scenarioNames = Object.keys(SCENARIOS);

const lastCalls = [];

/** Build a stateful mock `hass`; `onChange` is called after every service call. */
export function createHass(name, lang, onChange, dark = false) {
  const sc = SCENARIOS[name] ?? SCENARIOS["autumn-idle"];
  const states = {
    [ENTITY]: { entity_id: ENTITY, state: sc.state, attributes: structuredClone(sc.attrs) },
    "climate.airco": {
      entity_id: "climate.airco",
      state: sc.airco,
      attributes: {
        friendly_name: "Airco Climate", hvac_modes: ["off", "heat", "cool", "fan_only"],
        temperature: sc.airco === "cool" ? 20 : 28, fan_mode: "medium", fan_modes: ["auto", "low", "medium", "high"],
      },
    },
    "zone.home": { entity_id: "zone.home", state: "1", attributes: { friendly_name: "Home" } },
    "sensor.smart_climate_presence": {
      entity_id: "sensor.smart_climate_presence",
      state: sc.attrs.presence ?? "home",
      attributes: { friendly_name: "Woonkamer Presence" },
    },
  };
  states["sensor.woonkamer_temperatuur"] = {
    entity_id: "sensor.woonkamer_temperatuur",
    state: String(sc.attrs.current_temperature ?? 20),
    attributes: { friendly_name: "Woonkamer sensor", unit_of_measurement: "°C" },
  };
  if (sc.missing) delete states[ENTITY];
  if (sc.cv !== null) {
    states["climate.cv"] = {
      entity_id: "climate.cv",
      state: sc.cv,
      // Like the real one: the thermostat is named after its room, the card has to call it "CV".
      attributes: {
        friendly_name: lang === "nl" ? "Woonkamer" : "CV", hvac_modes: ["off", "heat"],
        temperature: sc.cv === "heat" ? 21 : null,
        hvac_action: sc.cvAction ?? (sc.cv === "heat" ? "heating" : "idle"),
      },
    };
  }
  const attrs = () => states[ENTITY].attributes;
  let pauseKind = sc.attrs.support_pause_kind ?? null;

  const hass = {
    language: lang,
    config: { time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    themes: { darkMode: dark },
    states,
    calls: lastCalls,
    callService(domain, service, data) {
      lastCalls.push({ domain, service, data });
      console.log("callService", domain, service, JSON.stringify(data));
      const a = attrs();
      if (domain === "climate" && service === "set_hvac_mode") {
        states[ENTITY].state = data.hvac_mode;
      } else if (service === "set_cooling_mode") {
        a.cooling_mode = data.mode;
        a.cooling_allowed = data.mode === "on" ? true : data.mode === "off" ? false : a.cooling_allowed;
      } else if (service === "set_heat_support") {
        a.support_enabled = data.enabled;
      } else if (service === "set_device_mode") {
        // Same bookkeeping as the backend: temporary modes carry an end time.
        const until = data.minutes ? inMin(Number(data.minutes)) : data.until ?? null;
        a.device_modes = {
          ...a.device_modes,
          [data.device]:
            data.mode === "auto"
              ? { mode: "auto", until: null, source: null }
              : { mode: data.mode, until, source: "user" },
        };
        a.support_paused_until = pausedUntil(a.device_modes);
        a.support_pause_kind = pauseKindOf(a.device_modes, pauseKind);
      } else if (service === "set_support_pause") {
        const end = data.minutes ? inMin(Number(data.minutes)) : data.until_morning ? nextMorning() : null;
        const next = { ...a.device_modes };
        pauseKind = data.until_morning ? "until_morning" : data.minutes ? "minutes" : "open";
        for (const d of DEVICES.filter((x) => x.tier === "support")) {
          next[d.entity_id] =
            data.enabled === false
              ? { mode: "auto", until: null, source: null }
              : { mode: "off", until: end, source: "pause" };
        }
        a.device_modes = next;
        a.support_paused_until = pausedUntil(next);
        a.support_pause_kind = pauseKindOf(next, pauseKind);
      } else if (service === "set_override_timer") {
        Object.assign(a, { mode: "override_timer", override_temperature: data.temperature, remaining_minutes: data.minutes });
      } else if (service === "set_override_next_node") {
        Object.assign(a, { mode: "override_next_node", override_temperature: data.temperature });
      } else if (service === "set_override_infinity") {
        Object.assign(a, { mode: "override_infinity", override_temperature: data.temperature });
      } else if (service === "warm_up") {
        if (data.enabled === false) Object.assign(a, { mode: "auto", warm_up: false });
        else Object.assign(a, { mode: "override_infinity", override_temperature: data.temperature, warm_up: true });
      } else if (service === "clear_override") {
        a.mode = "auto";
        a.warm_up = false;
      } else if (service === "set_schedule") {
        a.schedule = data.schedule;
      }
      onChange?.(structuredClone(hass.states));
      return Promise.resolve();
    },
    /** history/period/<start>?filter_entity_id=..&end_time=.. → plausible data. */
    callApi(method, path) {
      const m = /^history\/period\/([^?]+)\?(.*)$/.exec(path);
      if (!m) return Promise.resolve([]);
      const params = new URLSearchParams(m[2]);
      const id = params.get("filter_entity_id");
      const start = new Date(m[1]);
      const end = params.get("end_time") ? new Date(params.get("end_time")) : new Date();
      const rows = [];
      if (id === "sensor.smart_climate_presence") {
        // away until 07:10, home until 08:40, away until 12:20, home afterwards
        const seg = [[0, "away"], [7.17, "home"], [8.67, "away"], [12.33, "home"]];
        for (const [h, s] of seg) {
          const t = new Date(start.getTime() + h * 3600000);
          if (t <= end) rows.push({ entity_id: id, state: s, last_changed: t.toISOString() });
        }
      } else {
        const yesterday = params.get("end_time") !== null;
        for (let h = 0; start.getTime() + h * 3600000 <= end.getTime(); h += 0.5) {
          const base = yesterday ? 19.5 : 19;
          const t = base + 2.2 * Math.sin(((h - 9) / 24) * 2 * Math.PI) + (h > 7 && h < 9 ? -0.8 : 0);
          rows.push({
            entity_id: id,
            state: "heat",
            attributes: { current_temperature: Math.round(t * 10) / 10 },
            last_changed: new Date(start.getTime() + h * 3600000).toISOString(),
          });
        }
      }
      return Promise.resolve([rows]);
    },
  };
  return hass;
}

// Home Assistant's default light/dark palette (the variables the cards use).
export function applyTheme(theme) {
  const light = {
    "--primary-color": "#03a9f4",
    "--accent-color": "#ff9800",
    "--primary-text-color": "#212121",
    "--secondary-text-color": "#727272",
    "--text-primary-color": "#ffffff",
    "--disabled-text-color": "#bdbdbd",
    "--divider-color": "rgba(0, 0, 0, 0.12)",
    "--ha-card-background": "#ffffff",
    "--card-background-color": "#ffffff",
    "--secondary-background-color": "#e5e5e5",
    "--primary-background-color": "#fafafa",
    "--success-color": "#43a047",
  };
  const dark = {
    "--primary-color": "#03a9f4",
    "--accent-color": "#ff9800",
    "--primary-text-color": "#e1e1e1",
    "--secondary-text-color": "#9b9b9b",
    "--text-primary-color": "#ffffff",
    "--disabled-text-color": "#6f6f6f",
    "--divider-color": "rgba(225, 225, 225, 0.12)",
    "--ha-card-background": "#1c1c1c",
    "--card-background-color": "#1c1c1c",
    "--secondary-background-color": "#282828",
    "--primary-background-color": "#111111",
    "--success-color": "#43a047",
  };
  const vars = theme === "dark" ? dark : light;
  for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
  document.documentElement.style.colorScheme = theme === "dark" ? "dark" : "light";
  document.body.style.background = vars["--primary-background-color"];
  document.body.style.color = vars["--primary-text-color"];
}
