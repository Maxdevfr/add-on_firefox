(() => {
  "use strict";
  if (window.adePlusLoaded) return;
  window.adePlusLoaded = true;

  const DAY_LABEL_PATTERN = /^(Lundi|Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche)\s+(\d{2})\/(\d{2})\/(\d{4})/;
  const TIME_RANGE_PATTERN = /(\d{1,2})h(\d{2})\s*-\s*(\d{1,2})h(\d{2})/;
  const WEEK_BUTTON_PATTERN = /^S\d+-/;
  const EXAM_PATTERN = /\b(test|exam|examen|ds|contr[ôo]le|partiel|évaluation|soutenance)\b/i;
  const GROUP_PATTERN = /^([SQ]\d+[a-z]?|A\d-.*|.*Semestre.*|G\d+.*|TD\d.*|TP\d.*)$/i;
  const MONTHS = {
    janv: 0, févr: 1, mars: 2, avr: 3, mai: 4, juin: 5,
    juil: 6, août: 7, sept: 8, oct: 9, nov: 10, déc: 11,
  };

  const settings = {
    read(key, fallback) {
      try {
        const value = localStorage.getItem("adeplus:" + key);
        return value === null ? fallback : JSON.parse(value);
      } catch {
        return fallback;
      }
    },
    write(key, value) {
      try {
        localStorage.setItem("adeplus:" + key, JSON.stringify(value));
      } catch {}
    },
  };

  function toNumber(cssValue) {
    return parseFloat(cssValue) || 0;
  }

  function twoDigits(number) {
    return String(number).padStart(2, "0");
  }

  function formatTime(minutes) {
    return `${twoDigits(Math.floor(minutes / 60))}h${twoDigits(minutes % 60)}`;
  }

  function escapeHtml(text) {
    const replacements = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return String(text).replace(/[&<>"']/g, (char) => replacements[char]);
  }

  function capitalizeWords(text) {
    return text.toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (match, before, letter) => before + letter.toUpperCase());
  }

  function isSameDay(first, second) {
    return first.toDateString() === second.toDateString();
  }

  function minutesSinceMidnight(date) {
    return date.getHours() * 60 + date.getMinutes();
  }

  function createElement(tag, className, html) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (html !== undefined) element.innerHTML = html;
    return element;
  }

  function formatPersonName(rawName) {
    const [lastName, ...firstNames] = rawName.trim().split(/\s{2,}/);
    if (firstNames.length === 0) return capitalizeWords(lastName);
    return capitalizeWords(`${firstNames.join(" ")} ${lastName}`);
  }

  function softenColor(color) {
    const channels = color.match(/\d+/g);
    if (!channels) return color;
    const [red, green, blue] = channels.map(Number);
    const brightness = 0.299 * red + 0.587 * green + 0.114 * blue;
    return brightness > 235 ? "#9aa0a6" : color;
  }

  function parseCourse(ariaLabel) {
    const fields = ariaLabel
      .split(/\snull(?=\s|$)/)
      .map((field) => field.trim())
      .filter(Boolean);

    const course = {
      title: fields[0] || "Sans titre",
      rooms: [],
      places: [],
      teachers: [],
      groups: [],
      start: null,
      end: null,
    };

    for (const field of fields.slice(1)) {
      const time = field.match(TIME_RANGE_PATTERN);
      if (time) {
        course.start = Number(time[1]) * 60 + Number(time[2]);
        course.end = Number(time[3]) * 60 + Number(time[4]);
      } else if (field.includes(" / ") || field.includes(" : ")) {
        course.places.push(field);
      } else if (/\S\s{2,}\S/.test(field)) {
        course.teachers.push(formatPersonName(field));
      } else if (GROUP_PATTERN.test(field)) {
        course.groups.push(field);
      } else {
        course.rooms.push(field);
      }
    }

    course.isExam = EXAM_PATTERN.test(course.title);
    return course;
  }

  function readDays(planningGrid) {
    const gridLeft = toNumber(planningGrid.style.left);
    const labels = planningGrid.parentElement.querySelectorAll(".labelLegend");
    const days = [];

    for (const label of labels) {
      const match = label.textContent.trim().match(DAY_LABEL_PATTERN);
      if (!match) continue;
      const [, name, day, month, year] = match;
      days.push({
        name,
        date: new Date(Number(year), Number(month) - 1, Number(day)),
        left: toNumber(label.style.left) - gridLeft - 1,
        courses: [],
      });
    }

    days.sort((a, b) => a.left - b.left);
    days.forEach((day, index) => {
      const nextDay = days[index + 1];
      const previousDay = days[index - 1];
      if (nextDay) day.width = nextDay.left - day.left;
      else if (previousDay) day.width = day.left - previousDay.left;
      else day.width = toNumber(planningGrid.style.width);
    });

    return days;
  }

  function findDayAt(days, left) {
    let found = days[0];
    for (const day of days) {
      if (day.left <= left + 4) found = day;
    }
    return found;
  }

  function readPlanning() {
    const planningGrid = document.getElementById("Planning");
    if (!planningGrid) return null;

    const days = readDays(planningGrid);
    if (days.length === 0) return null;

    for (const block of planningGrid.querySelectorAll("table.event")) {
      const wrapper = block.parentElement;
      const textElement = wrapper.querySelector(".eventText[aria-label]");
      if (!textElement) continue;

      const course = parseCourse(textElement.getAttribute("aria-label"));
      if (course.start === null) continue;

      const left = toNumber(wrapper.style.left);
      const width = toNumber(block.style.width);
      const day = findDayAt(days, left);

      course.color = softenColor(block.style.backgroundColor || "#cccccc");
      course.date = day.date;
      course.offset = Math.min(1, Math.max(0, (left - day.left) / day.width));
      course.span = Math.min(1 - course.offset, Math.max(0.1, width / day.width));
      day.courses.push(course);
    }

    for (const day of days) {
      day.courses.sort((a, b) => a.start - b.start);
    }

    const weekLabel = planningGrid.parentElement.querySelector(".labelLegend");
    return { weekLabel: weekLabel ? weekLabel.textContent.trim() : "", days };
  }

  function getWeekButtons() {
    return [...document.querySelectorAll(".x-btn")].filter((button) =>
      WEEK_BUTTON_PATTERN.test(button.textContent.trim())
    );
  }

  function pressAdeButton(button) {
    const target = button.querySelector(".x-btn-text") || button;
    for (const type of ["mouseover", "mousedown", "mouseup", "click"]) {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, button: 0 }));
    }
  }

  function getWeekStartDate(button) {
    const match = button.textContent.trim().match(/-(\d{1,2})\s+([^\s.]+)\.?\s+(\d{2})$/);
    if (!match || !(match[2] in MONTHS)) return null;
    return new Date(2000 + Number(match[3]), MONTHS[match[2]], Number(match[1]));
  }

  function showWeekOffset(offset) {
    const buttons = getWeekButtons();
    const currentIndex = buttons.findIndex((button) => button.classList.contains("x-btn-pressed"));
    const target = buttons[currentIndex + offset];
    if (target) pressAdeButton(target);
  }

  function showCurrentWeek() {
    const now = new Date();
    const oneWeek = 7 * 24 * 60 * 60 * 1000;
    const target = getWeekButtons().find((button) => {
      const start = getWeekStartDate(button);
      return start && now >= start && now - start < oneWeek;
    });
    if (target) pressAdeButton(target);
  }

  let root;
  let content;
  let details;
  let isEnabled = settings.read("enabled", true);

  function buildInterface() {
    root = createElement("div", "adep");
    root.id = "adeplus-root";
    root.innerHTML = `
      <header class="adep-bar">
        <div class="adep-nav">
          <button class="adep-btn" data-action="previous" title="Semaine précédente (←)" aria-label="Semaine précédente">‹</button>
          <button class="adep-btn" data-action="next" title="Semaine suivante (→)" aria-label="Semaine suivante">›</button>
          <button class="adep-btn adep-btn-text" data-action="today" title="Revenir à cette semaine (T)">Aujourd'hui</button>
        </div>
        <h1 class="adep-week"></h1>
        <p class="adep-status"></p>
        <button class="adep-btn adep-btn-text adep-switch" data-action="original" title="Afficher la page ADE d'origine (O)">Vue ADE</button>
      </header>
      <main class="adep-content"></main>`;

    content = root.querySelector(".adep-content");

    root.addEventListener("click", (event) => {
      const button = event.target.closest("[data-action]");
      if (!button) return;
      const actions = {
        previous: () => showWeekOffset(-1),
        next: () => showWeekOffset(1),
        today: showCurrentWeek,
        original: () => setEnabled(false),
      };
      actions[button.dataset.action]?.();
    });

    details = createElement("div", "adep-details");
    details.hidden = true;
    details.addEventListener("click", (event) => {
      if (event.target === details || event.target.closest(".adep-close")) details.hidden = true;
    });
    root.appendChild(details);

    const returnButton = createElement("button", "adep-return", "Revenir à la vue simplifiée");
    returnButton.addEventListener("click", () => setEnabled(true));

    document.body.append(root, returnButton);
    document.addEventListener("keydown", handleShortcut);
  }

  function handleShortcut(event) {
    const isTyping = event.target.matches?.("input, textarea");
    if (isTyping || event.ctrlKey || event.metaKey || event.altKey) return;

    const key = event.key.toLowerCase();
    if (key === "o") return setEnabled(!isEnabled);
    if (!isEnabled) return;

    if (key === "escape") details.hidden = true;
    else if (key === "arrowleft") showWeekOffset(-1);
    else if (key === "arrowright") showWeekOffset(1);
    else if (key === "t") showCurrentWeek();
  }

  function setEnabled(enabled) {
    isEnabled = enabled;
    settings.write("enabled", enabled);
    document.documentElement.classList.toggle("adep-on", enabled);
    if (enabled) render();
  }

  function describeWeek(planning) {
    const firstDate = planning.days[0].date;
    const lastDate = planning.days[planning.days.length - 1].date;
    const weekNumber = planning.weekLabel.match(/^S(\d+)/)?.[1];
    const format = (date, options) => date.toLocaleDateString("fr-FR", options);

    const range =
      firstDate.getMonth() === lastDate.getMonth()
        ? `${firstDate.getDate()} – ${format(lastDate, { day: "numeric", month: "long", year: "numeric" })}`
        : `${format(firstDate, { day: "numeric", month: "long" })} – ${format(lastDate, { day: "numeric", month: "long", year: "numeric" })}`;

    return weekNumber ? `${range} <span class="adep-week-number">semaine ${weekNumber}</span>` : range;
  }

  function describeToday(planning) {
    const now = new Date();
    const today = planning.days.find((day) => isSameDay(day.date, now));
    if (!today || today.courses.length === 0) return "";

    const currentMinute = minutesSinceMidnight(now);
    const current = today.courses.find((course) => course.start <= currentMinute && currentMinute < course.end);
    const upcoming = today.courses.find((course) => course.start > currentMinute);
    const where = (course) => (course.rooms[0] ? `, ${escapeHtml(course.rooms[0])}` : "");

    if (current) {
      return `Maintenant : <strong>${escapeHtml(current.title)}</strong>${where(current)}, jusqu'à ${formatTime(current.end)}`;
    }
    if (upcoming) {
      return `Prochain cours : <strong>${escapeHtml(upcoming.title)}</strong>${where(upcoming)}, à ${formatTime(upcoming.start)}`;
    }
    return "Plus de cours aujourd'hui";
  }

  function courseCardHtml(course) {
    const duration = course.end - course.start;
    const rooms = course.rooms.join(", ");
    const showTeachers = course.teachers.length > 0 && duration >= 75;

    return `
      <span class="adep-course-time">${formatTime(course.start)} – ${formatTime(course.end)}</span>
      <span class="adep-course-title">${escapeHtml(course.title)}</span>
      ${rooms ? `<span class="adep-course-room">${escapeHtml(rooms)}</span>` : ""}
      ${showTeachers ? `<span class="adep-course-teacher">${escapeHtml(course.teachers.join(", "))}</span>` : ""}
      ${course.isExam ? `<span class="adep-course-tag">Évaluation</span>` : ""}`;
  }

  function showDetails(course) {
    const row = (label, values) => {
      const list = Array.isArray(values) ? values : [values];
      if (list.length === 0 || !list[0]) return "";
      return `<dt>${label}</dt><dd>${list.map(escapeHtml).join("<br>")}</dd>`;
    };
    const date = course.date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

    details.innerHTML = `
      <section class="adep-details-panel" style="--course-color:${course.color}" role="dialog" aria-label="${escapeHtml(course.title)}">
        <button class="adep-close" aria-label="Fermer">×</button>
        <p class="adep-details-date">${date}, ${formatTime(course.start)} – ${formatTime(course.end)}</p>
        <h2>${escapeHtml(course.title)}</h2>
        <dl>
          ${row("Salle", course.rooms)}
          ${row(course.teachers.length > 1 ? "Enseignants" : "Enseignant", course.teachers)}
          ${row("Groupes", course.groups.join(", "))}
          ${row("Lieu", course.places)}
        </dl>
      </section>`;
    details.hidden = false;
    details.querySelector(".adep-close").focus();
  }

  function getVisibleHours(courses) {
    let first = 8 * 60;
    let last = 18 * 60;
    for (const course of courses) {
      first = Math.min(first, course.start);
      last = Math.max(last, course.end);
    }
    return { first: Math.floor(first / 60) * 60, last: Math.ceil(last / 60) * 60 };
  }

  function render() {
    if (!isEnabled || !root) return;

    const planning = readPlanning();
    if (!planning) {
      content.innerHTML = `<p class="adep-message">Chargement du planning…</p>`;
      return;
    }

    root.querySelector(".adep-week").innerHTML = describeWeek(planning);
    root.querySelector(".adep-status").innerHTML = describeToday(planning);

    const allCourses = planning.days.flatMap((day) => day.courses);
    const hours = getVisibleHours(allCourses);
    const toPercent = (minutes) => ((minutes - hours.first) / (hours.last - hours.first)) * 100;

    const isWeekend = (day) => day.name === "Samedi" || day.name === "Dimanche";
    const days = planning.days.filter((day) => day.courses.length > 0 || !isWeekend(day));

    const now = new Date();
    const currentMinute = minutesSinceMidnight(now);

    const calendar = createElement("div", "adep-calendar");
    calendar.style.setProperty("--day-count", days.length);

    const header = createElement("div", "adep-calendar-header");
    header.appendChild(createElement("div"));
    for (const day of days) {
      const isToday = isSameDay(day.date, now);
      const shortName = day.name.slice(0, 3);
      header.appendChild(
        createElement("div", "adep-day-name" + (isToday ? " is-today" : ""), `${shortName}. <strong>${day.date.getDate()}</strong>`)
      );
    }

    const body = createElement("div", "adep-calendar-body");

    const hourColumn = createElement("div", "adep-hours");
    for (let minute = hours.first; minute < hours.last; minute += 60) {
      const label = createElement("span", "adep-hour", `${minute / 60}h`);
      label.style.top = toPercent(minute) + "%";
      hourColumn.appendChild(label);
    }
    body.appendChild(hourColumn);

    for (const day of days) {
      const isToday = isSameDay(day.date, now);
      const column = createElement("div", "adep-day" + (isToday ? " is-today" : ""));

      for (let minute = hours.first + 60; minute < hours.last; minute += 60) {
        const line = createElement("div", "adep-hour-line");
        line.style.top = toPercent(minute) + "%";
        column.appendChild(line);
      }

      for (const course of day.courses) {
        const classes = ["adep-course"];
        if (course.end - course.start < 60) classes.push("is-short");
        if (course.isExam) classes.push("is-exam");
        if (isToday && course.end <= currentMinute) classes.push("is-past");

        const card = createElement("button", classes.join(" "), courseCardHtml(course));
        card.style.setProperty("--course-color", course.color);
        card.style.top = toPercent(course.start) + "%";
        card.style.height = toPercent(course.end) - toPercent(course.start) + "%";
        card.style.left = `calc(${course.offset * 100}% + 2px)`;
        card.style.width = `calc(${course.span * 100}% - 4px)`;
        card.addEventListener("click", () => showDetails(course));
        column.appendChild(card);
      }

      if (isToday && currentMinute > hours.first && currentMinute < hours.last) {
        const nowLine = createElement("div", "adep-now");
        nowLine.style.top = toPercent(currentMinute) + "%";
        column.appendChild(nowLine);
      }

      body.appendChild(column);
    }

    calendar.append(header, body);
    content.replaceChildren(calendar);

    if (allCourses.length === 0) {
      content.appendChild(createElement("p", "adep-message adep-message-overlay", "Aucun cours cette semaine."));
    }
  }

  function start() {
    buildInterface();
    setEnabled(isEnabled);

    let pendingRender;
    const observer = new MutationObserver((mutations) => {
      const onlyOurChanges = mutations.every((mutation) => root.contains(mutation.target));
      if (onlyOurChanges) return;
      clearTimeout(pendingRender);
      pendingRender = setTimeout(render, 120);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style"],
    });

    setInterval(() => {
      if (isEnabled && !document.hidden) render();
    }, 60 * 1000);
  }

  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();
