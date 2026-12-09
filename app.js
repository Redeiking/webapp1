(function () {
  "use strict";

  var STORAGE_KEY = "lw_fb11_v1";
  var BACKUP_FORMAT = "torso-limbs-backup";
  var WEEKS = 12;
  var DEFAULT_FREQUENCY = 2;
  var SESSIONS = window.WORKOUT_SESSIONS;
  var state;
  var statusElement = document.getElementById("save-status");
  var shell = document.querySelector(".shell");
  var timerBar = document.getElementById("timer-bar");
  var timerCountdown = document.getElementById("timer-countdown");
  var timerExercise = document.getElementById("timer-exercise");
  var timer = { exerciseId: "", endsAt: 0, remaining: 180, interval: null };
  var deferredInstallPrompt = null;

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function createInitialState() {
    var weeklyFrequency = {};
    for (var week = 1; week <= WEEKS; week += 1) weeklyFrequency[week] = DEFAULT_FREQUENCY;
    return {
      schemaVersion: 5,
      selectedWeek: 1,
      currentFrequency: DEFAULT_FREQUENCY,
      weeklyFrequency: weeklyFrequency,
      frequencyOverrides: {},
      selectedDays: { 1: 1 },
      completed: {},
      workouts: {},
      sessionNotes: {},
      legacyData: null
    };
  }

  function showStatus(message, kind) {
    statusElement.textContent = message;
    statusElement.className = "status" + (kind ? " " + kind : "");
  }

  function getFrequency(week) {
    var value = Number(state.weeklyFrequency[week]);
    return value === 2 || value === 3 || value === 4 ? value : DEFAULT_FREQUENCY;
  }

  function inferFrequencyOverrides(frequencies) {
    var overrides = {};
    var previousFrequency = DEFAULT_FREQUENCY;
    for (var week = 1; week <= WEEKS; week += 1) {
      var frequency = Number(frequencies[week]);
      if (frequency !== 2 && frequency !== 3 && frequency !== 4) frequency = DEFAULT_FREQUENCY;
      if (frequency !== previousFrequency) overrides[week] = true;
      previousFrequency = frequency;
    }
    return overrides;
  }

  function normalizeState() {
    if (!isObject(state.weeklyFrequency)) state.weeklyFrequency = {};
    for (var week = 1; week <= WEEKS; week += 1) {
      var frequency = Number(state.weeklyFrequency[week]);
      state.weeklyFrequency[week] = frequency === 2 || frequency === 3 || frequency === 4 ? frequency : DEFAULT_FREQUENCY;
    }
    if (!isObject(state.frequencyOverrides)) state.frequencyOverrides = {};
    Object.keys(state.frequencyOverrides).forEach(function (week) {
      var weekNumber = Number(week);
      if (weekNumber < 1 || weekNumber > WEEKS || !state.frequencyOverrides[week]) {
        delete state.frequencyOverrides[week];
      } else {
        state.frequencyOverrides[week] = true;
      }
    });
    if (Number(state.selectedWeek) < 1 || Number(state.selectedWeek) > WEEKS) state.selectedWeek = 1;
    state.selectedWeek = Number(state.selectedWeek);
    state.currentFrequency = getFrequency(state.selectedWeek);
    if (!isObject(state.selectedDays)) state.selectedDays = {};
    if (!isObject(state.completed)) state.completed = {};
    if (!isObject(state.workouts)) state.workouts = {};
    if (!isObject(state.sessionNotes)) state.sessionNotes = {};
    for (var selectedWeek in state.selectedDays) {
      if (Object.prototype.hasOwnProperty.call(state.selectedDays, selectedWeek)) {
        var day = Number(state.selectedDays[selectedWeek]);
        if (!day || day > getFrequency(Number(selectedWeek))) delete state.selectedDays[selectedWeek];
        else state.selectedDays[selectedWeek] = day;
      }
    }
  }

  function getStartSession(week) {
    var total = 0;
    for (var current = 1; current < week; current += 1) total += getFrequency(current);
    return total % 2 === 0 ? "torso" : "limbs";
  }

  function sessionForDay(week, day) {
    var first = getStartSession(week);
    return (day - 1) % 2 === 0 ? first : (first === "torso" ? "limbs" : "torso");
  }

  function getCompleted(week) {
    if (!isObject(state.completed[week])) state.completed[week] = {};
    return state.completed[week];
  }

  function firstIncompleteDay(week) {
    var completed = getCompleted(week);
    for (var day = 1; day <= getFrequency(week); day += 1) {
      if (!completed[day]) return day;
    }
    return 0;
  }

  function getSelectedDay(week) {
    var selected = Number(state.selectedDays[week]);
    if (!selected || selected > getFrequency(week)) selected = firstIncompleteDay(week) || 1;
    return selected;
  }

  function serializeState() {
    return {
      schemaVersion: 5,
      selectedWeek: state.selectedWeek,
      currentFrequency: state.currentFrequency,
      weeklyFrequency: state.weeklyFrequency,
      frequencyOverrides: state.frequencyOverrides,
      selectedDays: state.selectedDays,
      completed: state.completed,
      workouts: state.workouts,
      sessionNotes: state.sessionNotes,
      legacyData: state.legacyData
    };
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeState()));
      showStatus("Modifiche salvate su questo dispositivo.", "saved");
      return true;
    } catch (error) {
      showStatus("Salvataggio non riuscito: controlla lo spazio disponibile nel browser.", "error");
      return false;
    }
  }

  function applyStoredObject(parsed) {
    state = createInitialState();
    if (parsed.schemaVersion === 5) {
      state.selectedWeek = parsed.selectedWeek;
      state.currentFrequency = parsed.currentFrequency;
      state.weeklyFrequency = isObject(parsed.weeklyFrequency) ? parsed.weeklyFrequency : state.weeklyFrequency;
      state.frequencyOverrides = isObject(parsed.frequencyOverrides) ?
        parsed.frequencyOverrides : inferFrequencyOverrides(state.weeklyFrequency);
      state.selectedDays = isObject(parsed.selectedDays) ? parsed.selectedDays : {};
      state.completed = isObject(parsed.completed) ? parsed.completed : {};
      state.workouts = isObject(parsed.workouts) ? parsed.workouts : {};
      state.sessionNotes = isObject(parsed.sessionNotes) ? parsed.sessionNotes : {};
      state.legacyData = parsed.legacyData === undefined ? null : parsed.legacyData;
      normalizeState();
      return false;
    }

    state.legacyData = parsed;
    var currentSchema = isObject(parsed.legacyData) && parsed.legacyData.schemaVersion === 3 ? parsed.legacyData : parsed;
    var oldFrequency = Number(currentSchema.currentFrequency || currentSchema.freq || parsed.freq);
    if (oldFrequency === 2 || oldFrequency === 3 || oldFrequency === 4) state.currentFrequency = oldFrequency;
    state.selectedWeek = Number(currentSchema.selectedWeek) >= 1 && Number(currentSchema.selectedWeek) <= WEEKS ? Number(currentSchema.selectedWeek) : 1;
    if (isObject(currentSchema.weeklyFrequency)) state.weeklyFrequency = currentSchema.weeklyFrequency;
    for (var oldWeek = 1; oldWeek <= WEEKS; oldWeek += 1) {
      if (!state.weeklyFrequency[oldWeek]) state.weeklyFrequency[oldWeek] = state.currentFrequency;
    }
    state.frequencyOverrides = inferFrequencyOverrides(state.weeklyFrequency);
    state.selectedDays = isObject(currentSchema.selectedDays) ? currentSchema.selectedDays : {};
    state.completed = isObject(currentSchema.completed) ? currentSchema.completed : {};
    state.workouts = isObject(currentSchema.workouts) ? currentSchema.workouts : {};
    state.sessionNotes = isObject(currentSchema.sessionNotes) ? currentSchema.sessionNotes : {};

    if (parsed.schemaVersion === 2 && isObject(parsed.exercises)) {
      if (!isObject(state.workouts[1])) state.workouts[1] = {};
      ["torso", "limbs"].forEach(function (sessionId) {
        if (!isObject(state.workouts[1][sessionId])) state.workouts[1][sessionId] = {};
        if (isObject(parsed.exercises[sessionId])) {
          Object.keys(parsed.exercises[sessionId]).forEach(function (exerciseId) {
            state.workouts[1][sessionId][exerciseId] = parsed.exercises[sessionId][exerciseId];
          });
        }
      });
    } else if (isObject(parsed.workouts) && !isObject(currentSchema.workouts)) {
      state.workouts = parsed.workouts;
    }

    migrateSessionDataToDays();
    if (!state.selectedDays[state.selectedWeek]) {
      state.selectedDays[state.selectedWeek] = parsed.activeSession === "limbs" ? 2 : 1;
    }
    normalizeState();
    return true;
  }

  function migrateSessionDataToDays() {
    var previousWorkouts = state.workouts;
    var previousNotes = state.sessionNotes;
    var workoutsByDay = {};
    var notesByDay = {};

    for (var week = 1; week <= WEEKS; week += 1) {
      for (var day = 1; day <= getFrequency(week); day += 1) {
        var sessionId = sessionForDay(week, day);
        var weekData = previousWorkouts[week];
        var sessionData = isObject(weekData) ? weekData[sessionId] : null;
        if (isObject(sessionData)) {
          if (!isObject(workoutsByDay[week])) workoutsByDay[week] = {};
          workoutsByDay[week][day] = {};
          workoutsByDay[week][day][sessionId] = {};
          Object.keys(sessionData).forEach(function (exerciseId) {
            var exercise = sessionData[exerciseId];
            if (!isObject(exercise)) return;
            var sets = {};
            if (isObject(exercise.sets)) {
              Object.keys(exercise.sets).forEach(function (setIndex) {
                if (isObject(exercise.sets[setIndex])) {
                  sets[setIndex] = Object.assign({}, exercise.sets[setIndex]);
                }
              });
            }
            workoutsByDay[week][day][sessionId][exerciseId] = {
              sets: sets,
              notes: typeof exercise.notes === "string" ? exercise.notes : ""
            };
          });
        }

        var weekNotes = previousNotes[week];
        if (isObject(weekNotes) && typeof weekNotes[sessionId] === "string") {
          if (!isObject(notesByDay[week])) notesByDay[week] = {};
          notesByDay[week][day] = weekNotes[sessionId];
        }
      }
    }

    state.workouts = workoutsByDay;
    state.sessionNotes = notesByDay;
  }

  function loadState() {
    var stored;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      showStatus("Impossibile leggere i dati locali in questo browser.", "error");
      return;
    }
    if (!stored) {
      state = createInitialState();
      return;
    }

    try {
      var parsed = JSON.parse(stored);
      if (!isObject(parsed)) throw new Error("Formato non valido");
      var migrated = applyStoredObject(parsed);
      if (migrated) persist();
    } catch (error) {
      state = createInitialState();
      showStatus("I dati salvati non sono leggibili: non sono stati sovrascritti.", "error");
    }
  }

  function getExerciseData(week, day, sessionId, exerciseId) {
    if (!isObject(state.workouts[week])) state.workouts[week] = {};
    if (!isObject(state.workouts[week][day])) state.workouts[week][day] = {};
    if (!isObject(state.workouts[week][day][sessionId])) state.workouts[week][day][sessionId] = {};
    if (!isObject(state.workouts[week][day][sessionId][exerciseId])) {
      state.workouts[week][day][sessionId][exerciseId] = { sets: {}, notes: "" };
    }
    var exercise = state.workouts[week][day][sessionId][exerciseId];
    if (!isObject(exercise.sets)) exercise.sets = {};
    if (typeof exercise.notes !== "string") exercise.notes = "";
    return exercise;
  }

  function getSessionNote(week, day) {
    if (!isObject(state.sessionNotes[week])) state.sessionNotes[week] = {};
    if (typeof state.sessionNotes[week][day] !== "string") state.sessionNotes[week][day] = "";
    return state.sessionNotes[week][day];
  }

  function makeButton(text, className, attributes) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    Object.keys(attributes || {}).forEach(function (key) {
      button.setAttribute(key, attributes[key]);
    });
    return button;
  }

  function renderSelectors() {
    var frequency = getFrequency(state.selectedWeek);
    document.getElementById("week-caption").textContent = "S" + state.selectedWeek;
    document.querySelectorAll(".frequency-button").forEach(function (button) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.frequency) === frequency));
    });

    var weekOptions = document.querySelector(".week-options");
    weekOptions.textContent = "";
    for (var week = 1; week <= WEEKS; week += 1) {
      var weekButton = makeButton("S" + week, "week-button", {
        "aria-pressed": String(week === state.selectedWeek),
        "aria-label": "Settimana " + week
      });
      weekButton.dataset.week = String(week);
      weekOptions.appendChild(weekButton);
    }

    var schedule = document.getElementById("schedule-list");
    var completed = getCompleted(state.selectedWeek);
    var nextDay = firstIncompleteDay(state.selectedWeek);
    schedule.textContent = "";
    for (var day = 1; day <= frequency; day += 1) {
      var sessionId = sessionForDay(state.selectedWeek, day);
      var isDone = Boolean(completed[day]);
      var item = makeButton("", "schedule-item" + (isDone ? " is-done" : ""), {
        "aria-current": String(day === getSelectedDay(state.selectedWeek)),
        "aria-label": "Giorno " + day + ": " + SESSIONS[sessionId].shortName + (isDone ? ", completato" : "")
      });
      item.dataset.day = String(day);
      item.dataset.session = sessionId;
      item.appendChild(document.createTextNode("Giorno " + day + ": " + SESSIONS[sessionId].shortName));
      if (isDone) {
        var check = document.createElement("span");
        check.className = "schedule-check";
        check.textContent = "✓";
        check.setAttribute("aria-hidden", "true");
        item.appendChild(check);
      }
      schedule.appendChild(item);
    }

    var nextLabel = document.getElementById("next-workout");
    if (nextDay) {
      nextLabel.textContent = "Prossima seduta da fare: Giorno " + nextDay + " — " + SESSIONS[sessionForDay(state.selectedWeek, nextDay)].shortName;
    } else {
      nextLabel.textContent = "Tutte le sedute della settimana sono completate ✓";
    }
  }

  function getPreviousDay(week, day, sessionId) {
    var previousWeek = week - 1;
    var previousFrequency = getFrequency(previousWeek);
    var nearestDay = 0;
    var nearestDistance = Infinity;
    for (var candidate = 1; candidate <= previousFrequency; candidate += 1) {
      if (sessionForDay(previousWeek, candidate) !== sessionId) continue;
      var distance = Math.abs(candidate - day);
      if (distance < nearestDistance) {
        nearestDay = candidate;
        nearestDistance = distance;
      }
    }
    return nearestDay;
  }

  function renderPreviousLoad(card, exercise, sessionId, day) {
    var week = state.selectedWeek;
    var box = document.createElement("div");
    box.className = "previous-load";
    if (week === 1) {
      box.textContent = "Prima settimana — fissa i carichi di partenza.";
      card.appendChild(box);
      return;
    }

    var previousWeek = week - 1;
    var previousDay = getPreviousDay(week, day, sessionId);
    var previous = previousDay && state.workouts[previousWeek] && state.workouts[previousWeek][previousDay] &&
      state.workouts[previousWeek][previousDay][sessionId] && state.workouts[previousWeek][previousDay][sessionId][exercise.id];
    var lines = [];
    if (previous && isObject(previous.sets)) {
      for (var setIndex = 0; setIndex < exercise.sets; setIndex += 1) {
        var set = previous.sets[setIndex];
        if (!set || (set.kg === "" && set.reps === "") || (set.kg == null && set.reps == null)) continue;
        var kg = set.kg == null || set.kg === "" ? "—" : set.kg + " kg";
        var reps = set.reps == null || set.reps === "" ? "—" : set.reps + " rip";
        lines.push("Serie " + (setIndex + 1) + ": " + kg + " × " + reps);
      }
    }
    var label = document.createElement("strong");
    label.textContent = "Settimana S" + previousWeek + ": ";
    box.appendChild(label);
    box.appendChild(document.createTextNode(lines.length ? lines.join(" | ") : "Nessun carico registrato in S" + previousWeek + "."));
    if (previous && previous.notes) {
      var note = document.createElement("span");
      note.className = "previous-note";
      note.textContent = "Nota precedente: " + previous.notes;
      box.appendChild(note);
    }
    card.appendChild(box);
  }

  function makeInput(week, day, sessionId, exercise, setIndex, type, value) {
    var label = document.createElement("label");
    label.className = "field";
    var input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.step = type === "kg" ? "0.1" : "1";
    input.inputMode = type === "kg" ? "decimal" : "numeric";
    input.autocomplete = "off";
    input.value = value == null ? "" : value;
    input.setAttribute("aria-label", type === "kg" ? "Carico in kg, serie " + (setIndex + 1) : "Ripetizioni, serie " + (setIndex + 1));
    input.dataset.week = String(week);
    input.dataset.day = String(day);
    input.dataset.session = sessionId;
    input.dataset.exercise = exercise.id;
    input.dataset.set = String(setIndex);
    input.dataset.valueType = type;
    label.appendChild(input);
    var unit = document.createElement("span");
    unit.className = "field-unit";
    unit.textContent = type;
    label.appendChild(unit);
    return label;
  }

  function formatTime(seconds) {
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }

  function closeTimer() {
    if (timer.interval) window.clearInterval(timer.interval);
    timer.interval = null;
    timer.exerciseId = "";
    timer.remaining = 180;
    timer.endsAt = 0;
    timerBar.hidden = true;
    shell.classList.remove("timer-open");
  }

  function updateTimer() {
    timer.remaining = Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000));
    if (timer.remaining <= 0) {
      closeTimer();
      showStatus("Recupero terminato: puoi ripartire.", "saved");
      return;
    }
    timerCountdown.textContent = formatTime(timer.remaining);
  }

  function startTimer(exercise) {
    if (timer.interval) window.clearInterval(timer.interval);
    timer.exerciseId = exercise.id;
    timer.remaining = 180;
    timer.endsAt = Date.now() + timer.remaining * 1000;
    timerExercise.textContent = exercise.name;
    timerCountdown.textContent = "3:00";
    timerBar.hidden = false;
    shell.classList.add("timer-open");
    timer.interval = window.setInterval(updateTimer, 250);
  }

  function renderRestButton(card, exercise) {
    var button = makeButton("Avvia il recupero di 3 min", "rest-start", {
      "aria-label": "Avvia il recupero di 3 min per " + exercise.name
    });
    button.addEventListener("click", function () {
      startTimer(exercise);
    });
    card.appendChild(button);
  }

  function renderExercises() {
    var week = state.selectedWeek;
    var day = getSelectedDay(week);
    var sessionId = sessionForDay(week, day);
    var session = SESSIONS[sessionId];
    document.getElementById("session-context").textContent = "Settimana S" + week + " · Giorno " + day;
    document.getElementById("session-title").textContent = "Giorno " + day + " — " + session.shortName;

    var panel = document.getElementById("exercise-panel");
    panel.textContent = "";
    session.exercises.forEach(function (exercise, index) {
      var data = getExerciseData(week, day, sessionId, exercise.id);
      var card = document.createElement("article");
      card.className = "exercise";
      card.dataset.exercise = exercise.id;
      var heading = document.createElement("div");
      heading.className = "exercise-heading";
      var order = document.createElement("span");
      order.className = "order";
      order.textContent = String(index + 1);
      order.setAttribute("aria-hidden", "true");
      var titleWrap = document.createElement("div");
      titleWrap.className = "exercise-title";
      var title = document.createElement("h3");
      title.textContent = exercise.name;
      var badge = document.createElement("span");
      badge.className = "sets-badge";
      badge.textContent = exercise.sets + " serie";
      titleWrap.appendChild(title);
      titleWrap.appendChild(badge);
      heading.appendChild(order);
      heading.appendChild(titleWrap);
      card.appendChild(heading);
      renderPreviousLoad(card, exercise, sessionId, day);

      var setList = document.createElement("div");
      setList.className = "set-list";
      for (var setIndex = 0; setIndex < exercise.sets; setIndex += 1) {
        var row = document.createElement("div");
        row.className = "set-row";
        var setLabel = document.createElement("span");
        setLabel.className = "set-label";
        setLabel.textContent = "Serie " + (setIndex + 1);
        row.appendChild(setLabel);
        var values = isObject(data.sets[setIndex]) ? data.sets[setIndex] : {};
        row.appendChild(makeInput(week, day, sessionId, exercise, setIndex, "kg", values.kg));
        row.appendChild(makeInput(week, day, sessionId, exercise, setIndex, "reps", values.reps));
        setList.appendChild(row);
      }
      card.appendChild(setList);

      var notesWrap = document.createElement("div");
      notesWrap.className = "notes-wrap";
      var notesLabel = document.createElement("label");
      notesLabel.className = "notes-label";
      notesLabel.textContent = "Note";
      var notes = document.createElement("textarea");
      notes.className = "notes";
      notes.rows = 2;
      notes.maxLength = 1000;
      notes.placeholder = "Aggiungi una nota per questo esercizio…";
      notes.value = data.notes;
      notes.setAttribute("aria-label", "Note per " + exercise.name);
      notes.dataset.week = String(week);
      notes.dataset.day = String(day);
      notes.dataset.session = sessionId;
      notes.dataset.exercise = exercise.id;
      notesLabel.appendChild(notes);
      notesWrap.appendChild(notesLabel);
      card.appendChild(notesWrap);
      renderRestButton(card, exercise);
      panel.appendChild(card);
    });

    renderSessionEnd(week, sessionId, day);
  }

  function renderSessionEnd(week, sessionId, day) {
    var container = document.getElementById("session-end");
    container.textContent = "";
    var label = document.createElement("label");
    label.className = "session-notes-label";
    label.htmlFor = "session-note";
    label.textContent = "NOTE DELLA SEDUTA";
    var notes = document.createElement("textarea");
    notes.id = "session-note";
    notes.className = "session-notes";
    notes.maxLength = 3000;
    notes.placeholder = "Com'è andata? Sensazioni, dolori, cosa cambiare la prossima volta...";
    notes.value = getSessionNote(week, day);
    notes.dataset.week = String(week);
    notes.dataset.day = String(day);
    notes.dataset.session = sessionId;
    container.appendChild(label);
    container.appendChild(notes);

    var complete = makeButton("✓ Segna allenamento completato", "complete-button", {
      id: "complete-session",
      "aria-label": "Segna allenamento completato"
    });
    var alreadyDone = Boolean(getCompleted(week)[day]);
    complete.disabled = alreadyDone;
    if (alreadyDone) complete.textContent = "✓ Allenamento completato";
    container.appendChild(complete);
  }

  function render() {
    renderSelectors();
    renderExercises();
  }

  function exportBackup() {
    var backup = {
      format: BACKUP_FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      data: serializeState()
    };
    var blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "backup-allenamento-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showStatus("Backup JSON esportato.", "saved");
  }

  function validateBackup(input) {
    var data = input;
    if (input.format === BACKUP_FORMAT && input.version === 1) data = input.data;
    if (!isObject(data) || [2, 3, 4, 5].indexOf(Number(data.schemaVersion)) === -1) {
      throw new Error("Formato backup non riconosciuto.");
    }
    if ((data.schemaVersion === 4 || data.schemaVersion === 5) && (!isObject(data.weeklyFrequency) || !isObject(data.completed) ||
        !isObject(data.workouts) || !isObject(data.sessionNotes))) {
      throw new Error("Il backup è incompleto o danneggiato.");
    }
    if (data.schemaVersion === 3 && (!isObject(data.weeklyFrequency) || !isObject(data.workouts))) {
      throw new Error("Il backup è incompleto o danneggiato.");
    }
    if (data.schemaVersion === 2 && !isObject(data.exercises) && !isObject(data.legacyData)) {
      throw new Error("Il backup non contiene dati riconoscibili.");
    }
    return data;
  }

  function importBackup(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onerror = function () {
      showStatus("Non è stato possibile leggere il file selezionato.", "error");
    };
    reader.onload = function () {
      var previousState = state;
      try {
        var parsed = JSON.parse(String(reader.result || ""));
        var imported = validateBackup(parsed);
        applyStoredObject(imported);
        if (!persist()) {
          state = previousState;
          render();
          return;
        }
        render();
        showStatus("Backup importato e applicato.", "saved");
      } catch (error) {
        state = previousState;
        showStatus(error.message || "Il file non è un backup valido.", "error");
      }
    };
    reader.readAsText(file);
  }

  function resetAll() {
    if (!window.confirm("Vuoi davvero azzerare tutti i dati di allenamento salvati su questo dispositivo?")) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      showStatus("Impossibile eliminare i dati locali.", "error");
      return;
    }
    closeTimer();
    state = createInitialState();
    render();
    showStatus("Dati azzerati. L'app è tornata allo stato iniziale.", "saved");
  }

  function showInstallInstructions() {
    var dialog = document.getElementById("install-dialog");
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
      return;
    }
    window.alert("Su iPhone/iPad: tocca Condividi → Aggiungi alla schermata Home. Su Android/Chrome: menu ⋮ → Installa app.");
  }

  function installApp() {
    if (!deferredInstallPrompt) {
      showInstallInstructions();
      return;
    }
    var promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    promptEvent.prompt();
    promptEvent.userChoice.then(function (choice) {
      if (choice && choice.outcome === "accepted") showStatus("Installazione dell'app avviata.", "saved");
      else showStatus("Installazione non completata. Puoi riprovare dal menu del browser.", "");
    }).catch(function () {
      showInstallInstructions();
    });
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator) || (location.protocol !== "https:" && location.hostname !== "localhost" && location.hostname !== "127.0.0.1")) return;
    navigator.serviceWorker.register("./sw.js").catch(function () {
      showStatus("Service worker non disponibile: verifica che l'app sia servita da HTTPS o localhost.", "error");
    });
  }

  function setFrequencyForWeek(week, frequency) {
    state.frequencyOverrides[week] = true;
    for (var currentWeek = week; currentWeek <= WEEKS; currentWeek += 1) {
      if (currentWeek !== week && state.frequencyOverrides[currentWeek]) break;
      state.weeklyFrequency[currentWeek] = frequency;
      if (Number(state.selectedDays[currentWeek]) > frequency) delete state.selectedDays[currentWeek];
    }
    state.currentFrequency = getFrequency(state.selectedWeek);
  }

  document.querySelectorAll(".frequency-button").forEach(function (button) {
    button.addEventListener("click", function () {
      var frequency = Number(button.dataset.frequency);
      setFrequencyForWeek(state.selectedWeek, frequency);
      persist();
      render();
    });
  });

  document.querySelector(".week-options").addEventListener("click", function (event) {
    var button = event.target.closest("[data-week]");
    if (!button) return;
    state.selectedWeek = Number(button.dataset.week);
    state.currentFrequency = getFrequency(state.selectedWeek);
    if (!state.selectedDays[state.selectedWeek]) state.selectedDays[state.selectedWeek] = firstIncompleteDay(state.selectedWeek) || 1;
    persist();
    render();
  });

  document.getElementById("schedule-list").addEventListener("click", function (event) {
    var item = event.target.closest("[data-day]");
    if (!item) return;
    state.selectedDays[state.selectedWeek] = Number(item.dataset.day);
    persist();
    render();
  });

  document.getElementById("session-end").addEventListener("click", function (event) {
    if (!event.target.closest("#complete-session")) return;
    var week = state.selectedWeek;
    var day = getSelectedDay(week);
    getCompleted(week)[day] = true;
    var nextDay = firstIncompleteDay(week);
    if (nextDay) state.selectedDays[week] = nextDay;
    persist();
    render();
  });

  document.getElementById("exercise-panel").addEventListener("input", function (event) {
    var input = event.target;
    if (!input.dataset || !input.dataset.exercise) return;
    var data = getExerciseData(Number(input.dataset.week), Number(input.dataset.day), input.dataset.session, input.dataset.exercise);
    if (input.dataset.valueType) {
      var setIndex = input.dataset.set;
      if (!isObject(data.sets[setIndex])) data.sets[setIndex] = {};
      data.sets[setIndex][input.dataset.valueType] = input.value;
    } else {
      data.notes = input.value;
    }
    persist();
  });

  document.getElementById("session-end").addEventListener("input", function (event) {
    var input = event.target;
    if (input.id !== "session-note") return;
    var week = input.dataset.week;
    var day = input.dataset.day;
    if (!isObject(state.sessionNotes[week])) state.sessionNotes[week] = {};
    state.sessionNotes[week][day] = input.value;
    persist();
  });

  document.getElementById("timer-add").addEventListener("click", function () {
    if (!timer.exerciseId) return;
    timer.endsAt += 30000;
    timer.remaining += 30;
    timerCountdown.textContent = formatTime(timer.remaining);
  });

  document.getElementById("timer-close").addEventListener("click", closeTimer);
  document.getElementById("export-backup").addEventListener("click", exportBackup);
  document.getElementById("import-backup").addEventListener("click", function () {
    document.getElementById("backup-file").click();
  });
  document.getElementById("backup-file").addEventListener("change", function (event) {
    var file = event.target.files && event.target.files[0];
    importBackup(file);
    event.target.value = "";
  });
  document.getElementById("reset-data").addEventListener("click", resetAll);
  document.getElementById("install-app").addEventListener("click", installApp);
  document.getElementById("close-install-dialog").addEventListener("click", function () {
    document.getElementById("install-dialog").close();
  });
  document.getElementById("install-dialog").addEventListener("click", function (event) {
    if (event.target === event.currentTarget) event.currentTarget.close();
  });

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferredInstallPrompt = event;
  });
  window.addEventListener("appinstalled", function () {
    deferredInstallPrompt = null;
    showStatus("App installata sul dispositivo.", "saved");
  });

  state = createInitialState();
  loadState();
  render();
  if (!statusElement.classList.contains("error")) showStatus("Pronto: carichi e note si salvano automaticamente.", "");
  registerServiceWorker();
}());
