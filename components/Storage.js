const roles = [
  "Top",
  "Jungle",
  "Mid",
  "ADC",
  "Support"
];

const storageKey = "draft-assistant-frontend-teams";
const opggKey = "draft-assistant-opponent-data";

const $ = id => document.getElementById(id);

function make(tag, text = "", className = "") {
  const el = document.createElement(tag);

  el.textContent = text;

  if (className) {
    el.className = className;
  }

  return el;
}

function button(text, action, className = "") {
  const el = make("button", text, className);

  el.type = "button";

  el.addEventListener("click", action);

  return el;
}

function loadTeams() {
  try {
    const data = JSON.parse(
      localStorage.getItem(storageKey)
    );

    if (Array.isArray(data) && data.length) {
      return data;
    }

  } catch (error) {
    console.warn("Local storage unavailable:", error);
  }

  return [
    {
      id: "1",
      name: "Team 1",
      players: []
    }
  ];
}

function saveTeams(teams) {
  try {
    localStorage.setItem(
    "draft-assistant-frontend-teams",
    JSON.stringify(teams)
  );

  } catch (error) {
    alert(
      "Browser storage is unavailable. Changes may not persist."
    );
  }
}

function fillSelect(select, options) {
  select.replaceChildren();

  options.forEach(([value, label]) => {
    select.add(new Option(label, value));
  });
}

export {
  roles,
  $,
  make,
  button,
  loadTeams,
  saveTeams,
  fillSelect,
  opggKey
};