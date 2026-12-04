// Survivor Status UI. Mounts into #view-status.
// Browser only. Loads after status.js and before app.js.
// Exposes window.SGStatusUI = { getPayload, refresh, applyOps }.
(function () {
  const S   = window.SGStatus;
  const { el } = window.SGDom;

  function getStore() { try { return window.localStorage; } catch (_) { return null; } }
  const store = getStore();

  // ── State ──────────────────────────────────────────────────────────────────
  let hydration  = store ? S.loadHydration(store)  : S.defaultHydration();
  let nutrition  = store ? S.loadNutrition(store)  : S.defaultNutrition();
  let profile    = store ? S.loadProfile(store)    : S.defaultProfile();
  let medication = store ? S.loadMedication(store) : S.defaultMedication();
  let dismissed  = store ? S.loadDismissed(store)  : {};

  // ── Element refs ───────────────────────────────────────────────────────────
  const root       = document.getElementById("view-status");
  const notifArea  = document.getElementById("status-notif");

  // Hydration
  const hydConsumed   = document.getElementById("hyd-consumed");
  const hydTarget     = document.getElementById("hyd-target");
  const hydRemaining  = document.getElementById("hyd-remaining");
  const hydBar        = document.getElementById("hyd-bar");
  const hydLog        = document.getElementById("hyd-log");
  const hydWaterInput = document.getElementById("hyd-water-input");
  const hydWaterBtn   = document.getElementById("hyd-water-btn");
  const hydTargetInput = document.getElementById("hyd-target-input");
  const hydTargetBtn  = document.getElementById("hyd-target-btn");
  const hydWarn       = document.getElementById("hyd-warn");

  // Nutrition
  const nutConsumed   = document.getElementById("nut-consumed");
  const nutTarget     = document.getElementById("nut-target");
  const nutBar        = document.getElementById("nut-bar");
  const nutMealLabel  = document.getElementById("nut-meal-label");
  const nutMealKcal   = document.getElementById("nut-meal-kcal");
  const nutMealBtn    = document.getElementById("nut-meal-btn");
  const nutError      = document.getElementById("nut-error");
  const nutLog        = document.getElementById("nut-log");

  // Profile
  const profAge       = document.getElementById("prof-age");
  const profHeight    = document.getElementById("prof-height");
  const profWeight    = document.getElementById("prof-weight");
  const profSex       = document.getElementById("prof-sex");
  const profActivity  = document.getElementById("prof-activity");
  const profSave      = document.getElementById("prof-save");
  const profNote      = document.getElementById("prof-note");

  // Medication
  const medName       = document.getElementById("med-name");
  const medDosage     = document.getElementById("med-dosage");
  const medTimes      = document.getElementById("med-times");
  const medAddBtn     = document.getElementById("med-add-btn");
  const medError      = document.getElementById("med-error");
  const medList       = document.getElementById("med-list");

  // ── Notifications ──────────────────────────────────────────────────────────
  const NOTIF_COOLDOWN = 30 * 60 * 1000; // 30 min between same-type reminders

  function isDismissed(key) {
    const ts = dismissed[key];
    if (!ts) return false;
    return Date.now() - ts < NOTIF_COOLDOWN;
  }

  function dismiss(key) {
    dismissed[key] = Date.now();
    if (store) S.saveDismissed(store, dismissed);
  }

  function showNotif(id, type, text) {
    // type: "reminder" | "success"
    if (isDismissed(id)) return;
    if (notifArea.querySelector("[data-nid='" + id + "']")) return; // already showing
    const bar = el("div", "status-notif-bar notif-" + type);
    bar.dataset.nid = id;
    bar.setAttribute("role", type === "reminder" ? "alert" : "status");
    const msg = el("span", "notif-text", text);
    const btn = el("button", "notif-dismiss", "\u00D7");
    btn.setAttribute("aria-label", "Dismiss");
    btn.type = "button";
    btn.addEventListener("click", () => { dismiss(id); bar.remove(); });
    bar.append(msg, btn);
    notifArea.appendChild(bar);
    if (type === "success") setTimeout(() => bar.remove(), 4000);
  }

  function clearNotif(id) {
    const bar = notifArea.querySelector("[data-nid='" + id + "']");
    if (bar) bar.remove();
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  function pct(consumed, target) {
    if (!target || target <= 0) return 0;
    return Math.min(100, Math.round((consumed / target) * 100));
  }

  function renderHydration() {
    const consumed  = S.totalMl(hydration.logs);
    const target    = hydration.targetMl;
    const remaining = Math.max(0, target - consumed);
    const p         = pct(consumed, target);

    hydConsumed.textContent  = consumed + " ml";
    hydTarget.textContent    = target + " ml";
    hydRemaining.textContent = remaining + " ml remaining";
    hydBar.style.width = p + "%";
    hydBar.setAttribute("aria-valuenow", String(p));
    hydBar.className = "status-bar-fill" + (p >= 100 ? " bar-full" : p < 40 ? " bar-low" : "");
    hydTargetInput.value = target;

    // Today's log
    const logs = S.todayLogs(hydration.logs);
    if (!logs.length) {
      hydLog.replaceChildren(el("li", "placeholder", "No water logged today."));
    } else {
      hydLog.replaceChildren(...logs.map((e) => {
        const li = el("li", "status-log-entry");
        const t  = new Date(e.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        li.textContent = "+ " + e.ml + " ml at " + t;
        return li;
      }).reverse());
    }

    // Warning bar
    if (p < 50) {
      hydWarn.hidden = false;
      hydWarn.textContent = p === 0
        ? "No water logged today — remember to drink water."
        : "Hydration is running low (" + consumed + " of " + target + " ml) — remember to drink water.";
      showNotif("hyd-low", "reminder", "Hydration is running low — remember to drink water.");
    } else {
      hydWarn.hidden = true;
      clearNotif("hyd-low");
    }
  }

  function renderNutrition() {
    const consumed = S.totalKcal(nutrition.meals);
    const target   = S.estimateCalorieTarget(profile);
    const p        = target ? pct(consumed, target) : null;

    nutConsumed.textContent = consumed + " kcal";
    if (target) {
      nutTarget.textContent = "of " + target + " kcal estimated target";
      nutBar.style.width    = (p || 0) + "%";
      nutBar.setAttribute("aria-valuenow", String(p || 0));
      nutBar.className = "status-bar-fill" + (p >= 100 ? " bar-full" : p < 40 ? " bar-low" : "");
    } else {
      nutTarget.textContent = "— set your profile to see a calorie target";
      nutBar.style.width = "0%";
    }

    const meals = S.todayMeals(nutrition.meals);
    if (!meals.length) {
      nutLog.replaceChildren(el("li", "placeholder", "No meals logged today."));
    } else {
      nutLog.replaceChildren(...meals.map((m) => {
        const li = el("li", "status-log-entry");
        const t  = new Date(m.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        li.textContent = m.label + " — " + m.kcal + " kcal at " + t;
        return li;
      }).reverse());
    }
  }

  function renderProfile() {
    const p = profile;
    if (p.age)        profAge.value      = p.age;
    if (p.heightCm)   profHeight.value   = p.heightCm;
    if (p.weightKg)   profWeight.value   = p.weightKg;
    if (p.sex)        profSex.value      = p.sex;
    if (p.activityLevel) profActivity.value = p.activityLevel;
    const t = S.estimateCalorieTarget(p);
    profNote.textContent = t
      ? "Estimated daily calorie need: " + t + " kcal (Mifflin-St Jeor formula, guidance only)."
      : "Fill in age, height, weight and sex to estimate your daily calorie target.";
  }

  function renderMedication() {
    if (!medication.meds.length) {
      medList.replaceChildren(el("li", "placeholder", "No medications recorded."));
      return;
    }
    const doses = S.doseStatusToday(medication);
    const doseMap = {};
    doses.forEach((d) => { doseMap[d.medId + "_" + d.time] = d; });

    medList.replaceChildren(...medication.meds.map((m) => {
      const li = el("li", "med-entry");
      const header = el("div", "med-header");
      const title  = el("strong", "med-name", m.name + (m.dosage ? " — " + m.dosage : ""));
      const del    = el("button", "secondary-btn med-del", "Remove");
      del.type = "button";
      del.addEventListener("click", () => {
        const r = S.removeMedication(medication, m.id);
        if (r.ok) { medication = r.medication; if (store) S.saveMedication(store, medication); renderMedication(); }
      });
      header.append(title, del);
      li.appendChild(header);

      const timeList = el("ul", "med-times-list");
      m.times.forEach((t) => {
        const key = m.id + "_" + t;
        const d   = doseMap[key];
        const tli = el("li", "med-time" + (d && d.taken ? " dose-taken" : d && d.overdue ? " dose-overdue" : ""));
        const timeLabel = el("span", "med-time-label", t + (d && d.taken ? " ✓ taken" : d && d.overdue ? " ⚠ overdue" : " upcoming"));
        tli.appendChild(timeLabel);
        if (d && !d.taken) {
          const btn = el("button", "secondary-btn dose-btn", "Mark taken");
          btn.type = "button";
          btn.addEventListener("click", () => {
            const r = S.recordDose(medication, m.id, true);
            if (r.ok) {
              medication = r.medication;
              if (store) S.saveMedication(store, medication);
              showNotif("dose-" + m.id + "-" + t, "success", m.name + " at " + t + " marked as taken.");
              renderMedication();
            }
          });
          tli.appendChild(btn);
        }
        timeList.appendChild(tli);
      });
      li.appendChild(timeList);
      return li;
    }));

    // Overdue reminders
    doses.filter((d) => d.overdue).forEach((d) => {
      const key = "med-overdue-" + d.medId + "-" + d.time;
      showNotif(key, "reminder", d.medName + " was due at " + d.time + " — mark it taken or skipped.");
    });
  }

  function renderAll() {
    renderHydration();
    renderNutrition();
    renderProfile();
    renderMedication();
  }

  // ── Hydration form ─────────────────────────────────────────────────────────
  hydWaterBtn.addEventListener("click", () => {
    const ml = parseInt(hydWaterInput.value, 10);
    const r  = S.addWater(hydration, ml);
    if (!r.ok) { showNotif("hyd-err", "reminder", r.error); return; }
    hydration = r.hydration;
    if (store) S.saveHydration(store, hydration);
    hydWaterInput.value = "";
    clearNotif("hyd-err");
    showNotif("hyd-add-" + Date.now(), "success", ml + " ml logged.");
    renderHydration();
    document.dispatchEvent(new CustomEvent("sg:status", { detail: { kind: "hydration" } }));
  });

  hydTargetBtn.addEventListener("click", () => {
    const ml = parseInt(hydTargetInput.value, 10);
    const r  = S.setWaterTarget(hydration, ml);
    if (!r.ok) { showNotif("hyd-tgt-err", "reminder", r.error); return; }
    hydration = r.hydration;
    if (store) S.saveHydration(store, hydration);
    clearNotif("hyd-tgt-err");
    showNotif("hyd-tgt-ok", "success", "Water target set to " + ml + " ml.");
    renderHydration();
  });

  // ── Nutrition form ─────────────────────────────────────────────────────────
  nutMealBtn.addEventListener("click", () => {
    const label = nutMealLabel.value.trim();
    const kcal  = nutMealKcal.value;
    const r     = S.addMeal(nutrition, label || "Meal", kcal);
    if (!r.ok) { nutError.textContent = r.error; return; }
    nutrition = r.nutrition;
    if (store) S.saveNutrition(store, nutrition);
    nutMealLabel.value = "";
    nutMealKcal.value  = "";
    nutError.textContent = "";
    showNotif("nut-add-" + Date.now(), "success", (label || "Meal") + " logged.");
    renderNutrition();
    document.dispatchEvent(new CustomEvent("sg:status", { detail: { kind: "nutrition" } }));
  });

  // ── Profile form ───────────────────────────────────────────────────────────
  profSave.addEventListener("click", () => {
    const fields = {
      age:           profAge.value      || null,
      heightCm:      profHeight.value   || null,
      weightKg:      profWeight.value   || null,
      sex:           profSex.value      || null,
      activityLevel: profActivity.value || null,
    };
    profile = S.setProfile(profile, fields);
    if (store) S.saveProfile(store, profile);
    renderProfile();
    renderNutrition(); // calorie target may change
    profNote.textContent = "Profile saved. " + (S.estimateCalorieTarget(profile)
      ? "Estimated daily calorie need: " + S.estimateCalorieTarget(profile) + " kcal."
      : "Add age, height, weight and sex for a calorie estimate.");
  });

  // ── Medication form ────────────────────────────────────────────────────────
  medAddBtn.addEventListener("click", () => {
    const name   = medName.value.trim();
    const dosage = medDosage.value.trim();
    const times  = medTimes.value.split(",").map((t) => t.trim()).filter((t) => /^\d{2}:\d{2}$/.test(t));
    const r = S.addMedication(medication, name, dosage, times.length ? times : ["08:00"]);
    if (!r.ok) { medError.textContent = r.error; return; }
    medication = r.medication;
    if (store) S.saveMedication(store, medication);
    medName.value   = "";
    medDosage.value = "";
    medTimes.value  = "";
    medError.textContent = "";
    showNotif("med-add-" + Date.now(), "success", name + " added to your medication schedule.");
    renderMedication();
  });

  // ── Tab focus ──────────────────────────────────────────────────────────────
  document.addEventListener("sg:tab", (e) => {
    if (e.detail !== "status") return;
    renderAll();
  });

  // ── External API ───────────────────────────────────────────────────────────
  // Called by app.js to include status in chat context (like inventory).
  function getPayload() {
    return S.toPayload(hydration, nutrition, profile, medication);
  }

  // Called by app.js after a chat reply that includes status ops.
  // ops: [{ kind, ...fields }]
  function applyOps(ops) {
    if (!Array.isArray(ops)) return [];
    const results = [];
    ops.forEach((op) => {
      try {
        if (op.kind === "water") {
          const r = S.addWater(hydration, op.ml);
          if (r.ok) { hydration = r.hydration; if (store) S.saveHydration(store, hydration); }
          results.push({ ok: r.ok, text: r.ok ? "Logged " + op.ml + " ml of water." : r.error });
        } else if (op.kind === "meal") {
          const r = S.addMeal(nutrition, op.label, op.kcal);
          if (r.ok) { nutrition = r.nutrition; if (store) S.saveNutrition(store, nutrition); }
          results.push({ ok: r.ok, text: r.ok ? "Logged " + (op.label || "meal") + " (" + op.kcal + " kcal)." : r.error });
        } else if (op.kind === "dose") {
          const r = S.recordDose(medication, op.medId, true);
          if (r.ok) { medication = r.medication; if (store) S.saveMedication(store, medication); }
          results.push({ ok: r.ok, text: r.ok ? "Marked dose taken for " + op.medName + "." : r.error });
        }
      } catch (err) {
        results.push({ ok: false, text: "Could not apply op: " + err.message });
      }
    });
    renderAll();
    document.dispatchEvent(new CustomEvent("sg:status", { detail: { kind: "ops" } }));
    return results;
  }

  function refresh() { renderAll(); }

  window.SGStatusUI = { getPayload, applyOps, refresh };

  // Initial render (tab may not be visible yet, that's fine)
  renderAll();
})();
