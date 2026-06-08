import { machines as staticMachines, regionStats as staticRegionStats, services as staticServices } from "./catalog-data.js";

const icons = ["icon-field", "icon-route", "icon-gear"];

const machineGrid = document.querySelector("#machineGrid");
const serviceGrid = document.querySelector("#serviceGrid");
const regionStats = document.querySelector("#regionStats");
const machineSelect = document.querySelector("#machineSelect");
const leadForm = document.querySelector("#leadForm");
const formStatus = document.querySelector("#formStatus");

function svgIcon(id) {
  return `<svg aria-hidden="true"><use href="#${id}"></use></svg>`;
}

function renderMachines(machines) {
  machineGrid.innerHTML = machines
    .map(
      (machine) => `
        <article class="machine-card">
          <div class="machine-image">
            <img src="${machine.cardImage || machine.image}" alt="${machine.name}" loading="lazy">
          </div>
          <div class="machine-body">
            <span class="machine-type">${machine.type}</span>
            <h3>${machine.name}</h3>
            <p class="machine-description">${machine.short}</p>
            <div class="spec-list">
              ${machine.specs
                .map(
                  (spec) => `
                    <div class="spec-row">
                      <span>${spec.label}</span>
                      <strong>${spec.value}</strong>
                    </div>
                  `
                )
                .join("")}
            </div>
            <p class="machine-fit"><strong>Подходит:</strong> ${machine.fit}</p>
            <div class="machine-footer">
              <span class="price">${machine.price}</span>
              <button class="button primary select-machine" type="button" data-machine="${machine.id}" aria-label="Выбрать ${machine.name}">
                ${svgIcon("icon-arrow")}
              </button>
            </div>
          </div>
        </article>
      `
    )
    .join("");

  machineSelect.innerHTML = machines
    .map((machine) => `<option value="${machine.id}">${machine.name}</option>`)
    .join("");

  document.querySelectorAll("[data-machine]").forEach((button) => {
    button.addEventListener("click", () => {
      machineSelect.value = button.dataset.machine;
      document.querySelector("#request").scrollIntoView({ behavior: "smooth" });
    });
  });
}

function renderServices(services) {
  serviceGrid.innerHTML = services
    .map(
      (service, index) => `
        <article class="service-card">
          <span class="service-icon">${svgIcon(icons[index] || "icon-bolt")}</span>
          <h3>${service.title}</h3>
          <p>${service.text}</p>
        </article>
      `
    )
    .join("");
}

function renderRegionStats(stats) {
  regionStats.innerHTML = stats
    .map(
      (item) => `
        <article class="region-stat">
          <strong>${item.value}</strong>
          <span>${item.label}</span>
          <p>${item.text}</p>
        </article>
      `
    )
    .join("");
}

async function loadCatalog() {
  let data = {
    machines: staticMachines,
    regionStats: staticRegionStats,
    services: staticServices
  };

  try {
    const response = await fetch("api/machines");
    if (response.ok) data = await response.json();
  } catch {
  }

  renderMachines(data.machines);
  renderRegionStats(data.regionStats);
  renderServices(data.services);
}

leadForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  formStatus.textContent = "Отправляем заявку...";

  const payload = Object.fromEntries(new FormData(leadForm).entries());
  let sent = false;

  try {
    const response = await fetch("api/leads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json();

    if (!response.ok) {
      formStatus.textContent = result.error || "Заявка не отправлена.";
      return;
    }

    sent = true;
  } catch {
    const leads = JSON.parse(localStorage.getItem("stavropolAgroLeads") || "[]");
    leads.unshift({ createdAt: new Date().toISOString(), ...payload });
    localStorage.setItem("stavropolAgroLeads", JSON.stringify(leads.slice(0, 20)));
  }

  leadForm.reset();
  formStatus.textContent = sent
    ? "Готово. Менеджер свяжется и уточнит детали подбора."
    : "Готово. Заявка подготовлена, менеджер сможет обработать ее после подключения формы.";
});

loadCatalog().catch(() => {
  machineGrid.innerHTML = "<p>Каталог временно не загрузился. Проверьте запуск сервера.</p>";
});
