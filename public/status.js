// Survivor Status: hydration, nutrition, medication. No DOM.
// Browser: window.SGStatus. Node: module.exports.
// Mirrors the inventory.js dual-environment pattern exactly.
(function (root) {
  const KEY_HYDRATION   = "sg-status-hydration";
  const KEY_NUTRITION   = "sg-status-nutrition";
  const KEY_PROFILE     = "sg-status-profile";
  const KEY_MEDICATION  = "sg-status-medication";
  const KEY_DISMISSED   = "sg-status-dismissed";

  const MAX_MED_NAME    = 60;
  const MAX_MED_DOSE    = 60;
  const MAX_LABEL       = 60;
  const MAX_MEDS        = 20;
  const MAX_MEALS       = 50;
  const MAX_WATER_LOGS  = 100;
  const ML_MIN          = 1;
  const ML_MAX          = 5000;
  const KCAL_MIN        = 1;
  const KCAL_MAX        = 9999;

  const ACTIVITY_LEVELS = ["sedentary", "light", "moderate", "active", "very active"];

  // ── Hydration ─────────────────────────────────────────────────────────────
  // log: [{ ml, ts }]; target: ml per day; profile overrides default
  function defaultHydration() {
    return { logs: [], targetMl: 2000 };
  }

  function loadHydration(storage) {
    try {
      const raw = JSON.parse(storage.getItem(KEY_HYDRATION) || "null");
      if (!raw || typeof raw !== "object") return defaultHydration();
      const logs = Array.isArray(raw.logs)
        ? raw.logs
            .filter((e) => e && Number.isFinite(e.ml) && e.ml >= ML_MIN && e.ml <= ML_MAX && typeof e.ts === "string")
            .slice(-MAX_WATER_LOGS)
        : [];
      const targetMl = Number.isInteger(raw.targetMl) && raw.targetMl >= 100 && raw.targetMl <= 20000
        ? raw.targetMl : 2000;
      return { logs, targetMl };
    } catch (_) { return defaultHydration(); }
  }

  function saveHydration(storage, h) {
    try { storage.setItem(KEY_HYDRATION, JSON.stringify(h)); return true; } catch (_) { return false; }
  }

  // Returns entries that fall within the current calendar day (device local time).
  function todayLogs(logs) {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    return logs.filter((e) => new Date(e.ts) >= start);
  }

  function totalMl(logs) {
    return todayLogs(logs).reduce((s, e) => s + e.ml, 0);
  }

  function addWater(h, ml) {
    const v = Math.round(Number(ml));
    if (!Number.isFinite(v) || v < ML_MIN || v > ML_MAX)
      return { ok: false, error: "Enter a water amount between 1 and 5000 ml." };
    const entry = { ml: v, ts: new Date().toISOString() };
    const logs = [...h.logs, entry].slice(-MAX_WATER_LOGS);
    return { ok: true, hydration: { ...h, logs } };
  }

  function setWaterTarget(h, ml) {
    const v = Math.round(Number(ml));
    if (!Number.isFinite(v) || v < 100 || v > 20000)
      return { ok: false, error: "Target must be between 100 and 20 000 ml." };
    return { ok: true, hydration: { ...h, targetMl: v } };
  }

  // ── Nutrition ─────────────────────────────────────────────────────────────
  // meals: [{ label, kcal, ts }]; profile used to estimate target
  function defaultNutrition() { return { meals: [] }; }

  function loadNutrition(storage) {
    try {
      const raw = JSON.parse(storage.getItem(KEY_NUTRITION) || "null");
      if (!raw || typeof raw !== "object") return defaultNutrition();
      const meals = Array.isArray(raw.meals)
        ? raw.meals
            .filter((m) => m && typeof m.label === "string" && Number.isFinite(m.kcal) && m.kcal > 0 && typeof m.ts === "string")
            .slice(-MAX_MEALS)
        : [];
      return { meals };
    } catch (_) { return defaultNutrition(); }
  }

  function saveNutrition(storage, n) {
    try { storage.setItem(KEY_NUTRITION, JSON.stringify(n)); return true; } catch (_) { return false; }
  }

  function todayMeals(meals) {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    return meals.filter((m) => new Date(m.ts) >= start);
  }

  function totalKcal(meals) {
    return todayMeals(meals).reduce((s, m) => s + m.kcal, 0);
  }

  function addMeal(n, label, kcal) {
    const cleanLbl = String(label || "").replace(/\s+/g, " ").trim().slice(0, MAX_LABEL) || "Meal";
    const v = Math.round(Number(kcal));
    if (!Number.isFinite(v) || v < KCAL_MIN || v > KCAL_MAX)
      return { ok: false, error: "Enter a calorie amount between 1 and 9999." };
    const entry = { label: cleanLbl, kcal: v, ts: new Date().toISOString() };
    const meals = [...n.meals, entry].slice(-MAX_MEALS);
    return { ok: true, nutrition: { ...n, meals } };
  }

  // ── Profile (for calorie estimation) ─────────────────────────────────────
  function defaultProfile() { return { age: null, heightCm: null, weightKg: null, activityLevel: "moderate", sex: null }; }

  function loadProfile(storage) {
    try {
      const raw = JSON.parse(storage.getItem(KEY_PROFILE) || "null");
      if (!raw || typeof raw !== "object") return defaultProfile();
      const age = Number.isInteger(raw.age) && raw.age >= 10 && raw.age <= 120 ? raw.age : null;
      const heightCm = Number.isFinite(raw.heightCm) && raw.heightCm >= 50 && raw.heightCm <= 300 ? raw.heightCm : null;
      const weightKg = Number.isFinite(raw.weightKg) && raw.weightKg >= 10 && raw.weightKg <= 500 ? raw.weightKg : null;
      const activityLevel = ACTIVITY_LEVELS.includes(raw.activityLevel) ? raw.activityLevel : "moderate";
      const sex = raw.sex === "male" || raw.sex === "female" ? raw.sex : null;
      return { age, heightCm, weightKg, activityLevel, sex };
    } catch (_) { return defaultProfile(); }
  }

  function saveProfile(storage, p) {
    try { storage.setItem(KEY_PROFILE, JSON.stringify(p)); return true; } catch (_) { return false; }
  }

  function setProfile(p, fields) {
    const next = { ...p };
    if (fields.age      != null) { const v = Math.round(Number(fields.age));      if (v >= 10  && v <= 120) next.age       = v; }
    if (fields.heightCm != null) { const v = Math.round(Number(fields.heightCm)); if (v >= 50  && v <= 300) next.heightCm  = v; }
    if (fields.weightKg != null) { const v = Number(fields.weightKg);             if (v >= 10  && v <= 500) next.weightKg  = v; }
    if (fields.sex      != null) { if (fields.sex === "male" || fields.sex === "female") next.sex = fields.sex; }
    if (fields.activityLevel != null) { if (ACTIVITY_LEVELS.includes(fields.activityLevel)) next.activityLevel = fields.activityLevel; }
    return next;
  }

  // Mifflin-St Jeor BMR × activity multiplier.  Returns null if data is incomplete.
  const ACTIVITY_MULT = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, "very active": 1.9 };
  function estimateCalorieTarget(profile) {
    const { age, heightCm, weightKg, activityLevel, sex } = profile;
    if (!age || !heightCm || !weightKg || !sex) return null;
    const bmr = sex === "male"
      ? 10 * weightKg + 6.25 * heightCm - 5 * age + 5
      : 10 * weightKg + 6.25 * heightCm - 5 * age - 161;
    const mult = ACTIVITY_MULT[activityLevel] || 1.55;
    return Math.round(bmr * mult);
  }

  // ── Medication ────────────────────────────────────────────────────────────
  // meds: [{ id, name, dosage, times: ["08:00","20:00"], doses: [{ts, taken}] }]
  function defaultMedication() { return { meds: [] }; }

  function loadMedication(storage) {
    try {
      const raw = JSON.parse(storage.getItem(KEY_MEDICATION) || "null");
      if (!raw || typeof raw !== "object") return defaultMedication();
      const meds = Array.isArray(raw.meds)
        ? raw.meds
            .filter((m) => m && typeof m.id === "string" && typeof m.name === "string")
            .slice(-MAX_MEDS)
            .map((m) => ({
              id:     m.id,
              name:   String(m.name).slice(0, MAX_MED_NAME),
              dosage: String(m.dosage || "").slice(0, MAX_MED_DOSE),
              times:  Array.isArray(m.times) ? m.times.filter((t) => /^\d{2}:\d{2}$/.test(t)).slice(0, 8) : ["08:00"],
              doses:  Array.isArray(m.doses) ? m.doses.filter((d) => d && typeof d.ts === "string").slice(-60) : [],
            }))
        : [];
      return { meds };
    } catch (_) { return defaultMedication(); }
  }

  function saveMedication(storage, med) {
    try { storage.setItem(KEY_MEDICATION, JSON.stringify(med)); return true; } catch (_) { return false; }
  }

  function newMedId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function addMedication(med, name, dosage, times) {
    if (med.meds.length >= MAX_MEDS) return { ok: false, error: "Maximum of " + MAX_MEDS + " medications." };
    const cleanName = String(name || "").replace(/\s+/g, " ").trim().slice(0, MAX_MED_NAME);
    if (!cleanName) return { ok: false, error: "Enter a medication name." };
    const cleanDose = String(dosage || "").replace(/\s+/g, " ").trim().slice(0, MAX_MED_DOSE);
    const cleanTimes = Array.isArray(times)
      ? times.filter((t) => /^\d{2}:\d{2}$/.test(t)).slice(0, 8)
      : ["08:00"];
    const entry = { id: newMedId(), name: cleanName, dosage: cleanDose, times: cleanTimes, doses: [] };
    return { ok: true, medication: { meds: [...med.meds, entry] } };
  }

  function removeMedication(med, id) {
    return { ok: true, medication: { meds: med.meds.filter((m) => m.id !== id) } };
  }

  function recordDose(med, id, taken) {
    const meds = med.meds.map((m) => {
      if (m.id !== id) return m;
      const dose = { ts: new Date().toISOString(), taken: !!taken };
      return { ...m, doses: [...m.doses, dose].slice(-60) };
    });
    return { ok: true, medication: { meds } };
  }

  // For each scheduled time today, return { time, taken: bool|null, overdue: bool }.
  function doseStatusToday(med) {
    const now = new Date();
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    const result = [];
    med.meds.forEach((m) => {
      m.times.forEach((t) => {
        const [h, min] = t.split(":").map(Number);
        const scheduled = new Date(); scheduled.setHours(h, min, 0, 0);
        const todayDoses = m.doses.filter((d) => new Date(d.ts) >= todayStart);
        // Simple: consider taken if any dose recorded after scheduled time today.
        const taken = todayDoses.some((d) => {
          const dts = new Date(d.ts);
          return dts >= scheduled && d.taken;
        });
        const missed = !taken && scheduled < now;
        result.push({ medId: m.id, medName: m.name, dosage: m.dosage, time: t, taken, overdue: missed });
      });
    });
    return result;
  }

  // ── Dismissed reminders ───────────────────────────────────────────────────
  // Tracks which reminder types were dismissed and when, so they don't repeat within a window.
  function loadDismissed(storage) {
    try {
      return JSON.parse(storage.getItem(KEY_DISMISSED) || "{}");
    } catch (_) { return {}; }
  }
  function saveDismissed(storage, d) {
    try { storage.setItem(KEY_DISMISSED, JSON.stringify(d)); } catch (_) { /* ignore */ }
  }

  // ── Summary payload for the chat ──────────────────────────────────────────
  function toPayload(h, n, p, med) {
    const consumed = totalMl(h.logs);
    const kcal = totalKcal(n.meals);
    const target = estimateCalorieTarget(p);
    const doses = doseStatusToday(med);
    return {
      hydration: { consumedMl: consumed, targetMl: h.targetMl, remainingMl: Math.max(0, h.targetMl - consumed) },
      nutrition: { consumedKcal: kcal, targetKcal: target },
      medications: doses.map((d) => ({ name: d.medName, time: d.time, taken: d.taken, overdue: d.overdue })),
    };
  }

  const api = {
    KEY_HYDRATION, KEY_NUTRITION, KEY_PROFILE, KEY_MEDICATION, KEY_DISMISSED,
    ACTIVITY_LEVELS,
    defaultHydration, loadHydration, saveHydration, addWater, setWaterTarget, totalMl, todayLogs,
    defaultNutrition, loadNutrition, saveNutrition, addMeal, totalKcal, todayMeals,
    defaultProfile, loadProfile, saveProfile, setProfile, estimateCalorieTarget,
    defaultMedication, loadMedication, saveMedication, addMedication, removeMedication, recordDose, doseStatusToday,
    loadDismissed, saveDismissed,
    toPayload,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SGStatus = api;
})(typeof window !== "undefined" ? window : this);
