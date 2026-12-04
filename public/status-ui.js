// Survivor Status UI. Mounts into #view-status.
// Browser only. Loads after status.js and app.js.
// Exposes window.SGStatusUI = { getPayload, refresh, applyOps }.
(function () {
  const S = window.SGStatus;
  const { el } = window.SGDom;

  function getStore() { try { return window.localStorage; } catch (_) { return null; } }
  const store = getStore();

  // ── State ─────────────────────────────────────────────────────────────────
  let hydration  = store ? S.loadHydration(store)  : S.defaultHydration();
  let nutrition  = store ? S.loadNutrition(store)  : S.defaultNutrition();
  let profile    = store ? S.loadProfile(store)    : S.defaultProfile();
  let medication = store ? S.loadMedication(store) : S.defaultMedication();
  let dismissed  = store ? S.loadDismissed(store)  : {};

  // Saves every status section to the offline cache and schedules a push to
  // the authoritative server store (revision-checked).
  function saveAll() {
    if (store) {
      S.saveHydration(store, hydration);
      S.saveNutrition(store, nutrition);
      S.saveProfile(store, profile);
      S.saveMedication(store, medication);
    }
    if (window.SGAppSync) window.SGAppSync.schedulePush();
  }

  // Server-confirmed state replaces the local model. No push: the server
  // already holds this state.
  function setServerState(raw) {
    if (!raw || typeof raw !== "object") return;
    if (raw.hydration) { hydration = S.loadHydration({ getItem: () => JSON.stringify(raw.hydration) }); }
    if (raw.nutrition) { nutrition = S.loadNutrition({ getItem: () => JSON.stringify(raw.nutrition) }); }
    if (raw.profile) { profile = S.loadProfile({ getItem: () => JSON.stringify(raw.profile) }); }
    if (raw.medication) { medication = S.loadMedication({ getItem: () => JSON.stringify(raw.medication) }); }
    if (store) {
      S.saveHydration(store, hydration);
      S.saveNutrition(store, nutrition);
      S.saveProfile(store, profile);
      S.saveMedication(store, medication);
    }
    renderAll();
    document.dispatchEvent(new CustomEvent("sg:status", { detail: { kind: "server" } }));
  }

  function getRawStatus() {
    return { hydration, nutrition, profile, medication };
  }

  // ── Element refs ──────────────────────────────────────────────────────────
  const notifArea     = document.getElementById("status-notif");

  // Hydration
  const hydConsumed   = document.getElementById("hyd-consumed");
  const hydRemaining  = document.getElementById("hyd-remaining");
  const hydBar        = document.getElementById("hyd-bar");
  const hydLog        = document.getElementById("hyd-log");
  const hydWaterInput = document.getElementById("hyd-water-input");
  const hydWaterBtn   = document.getElementById("hyd-water-btn");
  const hydTargetInput= document.getElementById("hyd-target-input");
  const hydTargetBtn  = document.getElementById("hyd-target-btn");
  const hydWarn       = document.getElementById("hyd-warn");
  const hydToggleBtn  = document.getElementById("hyd-toggle-btn");
  const hydPanel      = document.getElementById("hyd-panel");

  // Nutrition
  const nutConsumed   = document.getElementById("nut-consumed");
  const nutRemaining  = document.getElementById("nut-remaining");
  const nutBar        = document.getElementById("nut-bar");
  const nutMealLabel  = document.getElementById("nut-meal-label");
  const nutMealKcal   = document.getElementById("nut-meal-kcal");
  const nutMealBtn    = document.getElementById("nut-meal-btn");
  const nutError      = document.getElementById("nut-error");
  const nutLog        = document.getElementById("nut-log");
  const nutToggleBtn  = document.getElementById("nut-toggle-btn");
  const nutPanel      = document.getElementById("nut-panel");

  // Profile (inside nut panel)
  const profAge       = document.getElementById("prof-age");
  const profHeight    = document.getElementById("prof-height");
  const profWeight    = document.getElementById("prof-weight");
  const profSex       = document.getElementById("prof-sex");
  const profActivity  = document.getElementById("prof-activity");
  const profSave      = document.getElementById("prof-save");
  const profNote      = document.getElementById("prof-note");

  // Medication
  const medSummary    = document.getElementById("med-summary");
  const medBar        = document.getElementById("med-bar");
  const medTakenCount = document.getElementById("med-taken-count");
  const medNextDose   = document.getElementById("med-next-dose");
  const medName       = document.getElementById("med-name");
  const medDosage     = document.getElementById("med-dosage");
  const medTimes      = document.getElementById("med-times");
  const medAddBtn     = document.getElementById("med-add-btn");
  const medError      = document.getElementById("med-error");
  const medList       = document.getElementById("med-list");
  const medToggleBtn  = document.getElementById("med-toggle-btn");
  const medPanel      = document.getElementById("med-panel");

  // ── Toggle panels ─────────────────────────────────────────────────────────
  function togglePanel(panel, btn) {
    const open = panel.classList.toggle("open");
    btn.setAttribute("aria-expanded", String(open));
  }
  hydToggleBtn.addEventListener("click", () => togglePanel(hydPanel, hydToggleBtn));
  nutToggleBtn.addEventListener("click", () => togglePanel(nutPanel, nutToggleBtn));
  medToggleBtn.addEventListener("click", () => togglePanel(medPanel, medToggleBtn));

  // ── Notifications ─────────────────────────────────────────────────────────
  const NOTIF_COOLDOWN = 30 * 60 * 1000;

  function isDismissed(key) {
    const ts = dismissed[key];
    return ts && (Date.now() - ts < NOTIF_COOLDOWN);
  }
  function dismiss(key) {
    dismissed[key] = Date.now();
    if (store) S.saveDismissed(store, dismissed);
  }
  function showNotif(id, type, text) {
    if (isDismissed(id)) return;
    if (notifArea.querySelector("[data-nid='" + id + "']")) return;
    const bar = el("div", "status-notif-bar notif-" + type);
    bar.dataset.nid = id;
    bar.setAttribute("role", type === "reminder" ? "alert" : "status");
    const icon = el("span", "notif-icon", type === "success" ? "✅" : "🔥");
    const msg  = el("span", "notif-text", text);
    const btn  = el("button", "notif-dismiss", "✕");
    btn.setAttribute("aria-label", "Dismiss");
    btn.type = "button";
    btn.addEventListener("click", () => { dismiss(id); bar.remove(); });
    bar.append(icon, msg, btn);
    notifArea.appendChild(bar);
    if (type === "success") setTimeout(() => bar.remove(), 4000);
  }
  function clearNotif(id) {
    const bar = notifArea.querySelector("[data-nid='" + id + "']");
    if (bar) bar.remove();
  }

  // ── Helpers ───────────────────────────────────────────────────────────────
  function pct(consumed, target) {
    if (!target || target <= 0) return 0;
    return Math.min(100, Math.round((consumed / target) * 100));
  }
  function fmtL(ml) {
    return ml >= 1000 ? (ml / 1000).toFixed(1) + " L" : ml + " ml";
  }

  // ── Hydration render ──────────────────────────────────────────────────────
  function renderHydration() {
    const consumed  = S.totalMl(hydration.logs);
    const target    = hydration.targetMl;
    const remaining = Math.max(0, target - consumed);
    const p         = pct(consumed, target);

    hydConsumed.textContent  = fmtL(consumed) + " / " + fmtL(target);
    hydRemaining.textContent = fmtL(remaining) + " left";
    hydBar.style.width = p + "%";
    hydBar.setAttribute("aria-valuenow", String(p));
    hydTargetInput.value = target;

    const logs = S.todayLogs(hydration.logs);
    hydLog.replaceChildren(...(logs.length
      ? logs.slice().reverse().map((e) => {
          const li = el("li");
          li.textContent = "+ " + fmtL(e.ml) + " at " +
            new Date(e.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          return li;
        })
      : [Object.assign(el("li"), { textContent: "No water logged today." })]
    ));

    if (p < 50) {
      hydWarn.hidden = false;
      hydWarn.textContent = p === 0
        ? "No water logged today — remember to drink water."
        : "Hydration is running low (" + fmtL(consumed) + " of " + fmtL(target) + ").";
      showNotif("hyd-low", "reminder", "Hydration is running low — remember to drink water.");
    } else {
      hydWarn.hidden = true;
      clearNotif("hyd-low");
    }
  }

  // ── Nutrition render ──────────────────────────────────────────────────────
  function renderNutrition() {
    const consumed = S.totalKcal(nutrition.meals);
    const target   = S.estimateCalorieTarget(profile);
    const p        = target ? pct(consumed, target) : 0;
    const remaining = target ? Math.max(0, target - consumed) : null;

    nutConsumed.textContent  = consumed + " / " + (target ? target + " kcal" : "— kcal");
    nutRemaining.textContent = remaining !== null ? remaining.toLocaleString() + " kcal left" : "— kcal left";
    nutBar.style.width = p + "%";
    nutBar.setAttribute("aria-valuenow", String(p));

    const meals = S.todayMeals(nutrition.meals);
    nutLog.replaceChildren(...(meals.length
      ? meals.slice().reverse().map((m) => {
          const li = el("li");
          li.textContent = m.label + " — " + m.kcal + " kcal at " +
            new Date(m.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          return li;
        })
      : [Object.assign(el("li"), { textContent: "No meals logged today." })]
    ));

    if (profNote) {
      const t = S.estimateCalorieTarget(profile);
      profNote.textContent = t
        ? "Estimated: " + t + " kcal/day (Mifflin-St Jeor, guidance only)."
        : "Fill in age, height, weight and sex for a calorie estimate.";
    }
  }

  // ── Medication render ─────────────────────────────────────────────────────
  function renderMedication() {
    const doses   = S.doseStatusToday(medication);
    const taken   = doses.filter((d) => d.taken).length;
    const upcoming= doses.filter((d) => !d.taken && !d.overdue).length;
    const overdue = doses.filter((d) => d.overdue).length;
    const total   = doses.length;

    medSummary.textContent = taken + " taken · " + upcoming + " upcoming" +
      (overdue ? " · " + overdue + " overdue" : "");
    medBar.style.width = total ? pct(taken, total) + "%" : "0%";
    medBar.setAttribute("aria-valuenow", total ? String(pct(taken, total)) : "0");
    medTakenCount.textContent = taken + " dose" + (taken !== 1 ? "s" : "");

    // Next upcoming dose
    const now = new Date();
    const upcoming_doses = doses
      .filter((d) => !d.taken)
      .sort((a, b) => a.time.localeCompare(b.time));
    if (upcoming_doses.length) {
      const next = upcoming_doses[0];
      const [h, m] = next.time.split(":").map(Number);
      const scheduled = new Date(); scheduled.setHours(h, m, 0, 0);
      medNextDose.textContent = (scheduled < now ? "Today, " : "Today, ") + next.time + " — " + next.medName;
    } else {
      medNextDose.textContent = medication.meds.length ? "All done today" : "—";
    }

    // Schedule list
    if (!medication.meds.length) {
      medList.replaceChildren(Object.assign(el("li"), { textContent: "No medications recorded." }));
      return;
    }
    const doseMap = {};
    doses.forEach((d) => { doseMap[d.medId + "_" + d.time] = d; });

    medList.replaceChildren(...medication.meds.map((m) => {
      const li     = el("li", "med-entry");
      const header = el("div", "med-header");
      const title  = el("strong", "med-name", m.name + (m.dosage ? " — " + m.dosage : ""));
      const del    = el("button", "med-del", "Remove");
      del.type = "button";
      del.addEventListener("click", () => {
        const r = S.removeMedication(medication, m.id);
        if (r.ok) { medication = r.medication; saveAll(); renderMedication(); }
      });
      header.append(title, del);
      li.appendChild(header);

      const timeList = el("ul", "med-times-list");
      m.times.forEach((t) => {
        const d   = doseMap[m.id + "_" + t];
        const tli = el("li", "med-time" + (d && d.taken ? " dose-taken" : d && d.overdue ? " dose-overdue" : ""));
        const lbl = el("span", "med-time-label",
          t + (d && d.taken ? " ✓ taken" : d && d.overdue ? " ⚠ overdue" : " upcoming"));
        tli.appendChild(lbl);
        if (d && !d.taken) {
          const btn = el("button", "dose-btn", "Mark taken");
          btn.type = "button";
          btn.addEventListener("click", () => {
            const r = S.recordDose(medication, m.id, true);
            if (r.ok) {
              medication = r.medication;
              saveAll();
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
      showNotif("med-overdue-" + d.medId + "-" + d.time, "reminder",
        d.medName + " was due at " + d.time + " — mark it taken.");
    });
  }

  function renderAll() {
    renderHydration();
    renderNutrition();
    renderMedication();
  }

  // ── Hydration form ────────────────────────────────────────────────────────
  hydWaterBtn.addEventListener("click", () => {
    const r = S.addWater(hydration, parseInt(hydWaterInput.value, 10));
    if (!r.ok) { showNotif("hyd-err", "reminder", r.error); return; }
    hydration = r.hydration;
    saveAll();
    const ml = parseInt(hydWaterInput.value, 10);
    hydWaterInput.value = "";
    clearNotif("hyd-err");
    showNotif("hyd-add-" + Date.now(), "success", "Water logged successfully!");
    renderHydration();
    document.dispatchEvent(new CustomEvent("sg:status", { detail: { kind: "hydration" } }));
  });

  hydTargetBtn.addEventListener("click", () => {
    const r = S.setWaterTarget(hydration, parseInt(hydTargetInput.value, 10));
    if (!r.ok) { showNotif("hyd-tgt-err", "reminder", r.error); return; }
    hydration = r.hydration;
    saveAll();
    clearNotif("hyd-tgt-err");
    showNotif("hyd-tgt-ok", "success", "Target set to " + fmtL(r.hydration.targetMl) + ".");
    renderHydration();
  });

  // ── Nutrition form ────────────────────────────────────────────────────────
  nutMealBtn.addEventListener("click", () => {
    const label = nutMealLabel.value.trim();
    const r     = S.addMeal(nutrition, label || "Meal", nutMealKcal.value);
    if (!r.ok) { nutError.textContent = r.error; return; }
    nutrition = r.nutrition;
    saveAll();
    nutMealLabel.value = "";
    nutMealKcal.value  = "";
    nutError.textContent = "";
    showNotif("nut-add-" + Date.now(), "success", (label || "Meal") + " logged.");
    renderNutrition();
    document.dispatchEvent(new CustomEvent("sg:status", { detail: { kind: "nutrition" } }));
  });

  // ── Profile form ──────────────────────────────────────────────────────────
  if (profSave) {
    profSave.addEventListener("click", () => {
      profile = S.setProfile(profile, {
        age:           profAge && profAge.value     || null,
        heightCm:      profHeight && profHeight.value   || null,
        weightKg:      profWeight && profWeight.value   || null,
        sex:           profSex && profSex.value      || null,
        activityLevel: profActivity && profActivity.value || null,
      });
      if (store) S.saveProfile(store, profile);
      saveAll();
      renderNutrition();
    });
  }

  // Restore profile field values
  function restoreProfile() {
    const p = profile;
    if (profAge     && p.age)           profAge.value      = p.age;
    if (profHeight  && p.heightCm)      profHeight.value   = p.heightCm;
    if (profWeight  && p.weightKg)      profWeight.value   = p.weightKg;
    if (profSex     && p.sex)           profSex.value      = p.sex;
    if (profActivity && p.activityLevel) profActivity.value = p.activityLevel;
  }
  restoreProfile();

  // ── Medication form ───────────────────────────────────────────────────────
  medAddBtn.addEventListener("click", () => {
    const name   = medName.value.trim();
    const dosage = medDosage.value.trim();
    const times  = medTimes.value.split(",").map((t) => t.trim()).filter((t) => /^\d{2}:\d{2}$/.test(t));
    const r = S.addMedication(medication, name, dosage, times.length ? times : ["08:00"]);
    if (!r.ok) { medError.textContent = r.error; return; }
    medication = r.medication;
    saveAll();
    medName.value   = "";
    medDosage.value = "";
    medTimes.value  = "";
    medError.textContent = "";
    showNotif("med-add-" + Date.now(), "success", name + " added to your medication schedule.");
    renderMedication();
  });

  // ── Tab focus ─────────────────────────────────────────────────────────────
  document.addEventListener("sg:tab", (e) => {
    if (e.detail !== "status") return;
    renderAll();
  });

  // ── External API ──────────────────────────────────────────────────────────
  function getPayload() {
    return S.toPayload(hydration, nutrition, profile, medication);
  }

  function applyOps(ops) {
    if (!Array.isArray(ops)) return [];
    const results = [];
    ops.forEach((op) => {
      try {
        if (op.kind === "water") {
          const r = S.addWater(hydration, op.ml);
          if (r.ok) { hydration = r.hydration; saveAll(); }
          results.push({ ok: r.ok, text: r.ok ? "Logged " + op.ml + " ml of water." : r.error });
        } else if (op.kind === "meal") {
          const r = S.addMeal(nutrition, op.label, op.kcal);
          if (r.ok) { nutrition = r.nutrition; saveAll(); }
          results.push({ ok: r.ok, text: r.ok ? "Logged " + (op.label || "meal") + " (" + op.kcal + " kcal)." : r.error });
        } else if (op.kind === "dose") {
          const r = S.recordDose(medication, op.medId, true);
          if (r.ok) { medication = r.medication; saveAll(); }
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

  window.SGStatusUI = { getPayload, getRawStatus, setServerState, applyOps, refresh: renderAll };

  renderAll();
})();
