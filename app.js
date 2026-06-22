const STORAGE_KEY = "zhusuan-renovation-budget-v1";

const defaultCategories = [
  { id: crypto.randomUUID(), name: "设计与施工", icon: "设", expanded: true, items: [] },
  { id: crypto.randomUUID(), name: "水电工程", icon: "水", expanded: false, items: [] },
  { id: crypto.randomUUID(), name: "泥木工程", icon: "木", expanded: false, items: [] },
  { id: crypto.randomUUID(), name: "油漆工程", icon: "漆", expanded: false, items: [] },
  { id: crypto.randomUUID(), name: "主材", icon: "材", expanded: false, items: [] },
  { id: crypto.randomUUID(), name: "家具家电", icon: "家", expanded: false, items: [] },
  { id: crypto.randomUUID(), name: "软装配饰", icon: "软", expanded: false, items: [] },
  { id: crypto.randomUUID(), name: "其他与备用金", icon: "备", expanded: false, items: [] },
];

let state = loadState();
let pendingConfirmAction = null;
let toastTimer = null;

const el = {
  budgetDisplay: document.querySelector("#budgetDisplay"),
  budgetInput: document.querySelector("#budgetInput"),
  budgetDialog: document.querySelector("#budgetDialog"),
  budgetForm: document.querySelector("#budgetForm"),
  editBudgetButton: document.querySelector("#editBudgetButton"),
  totalSpent: document.querySelector("#totalSpent"),
  differenceLabel: document.querySelector("#differenceLabel"),
  differenceValue: document.querySelector("#differenceValue"),
  usedPercent: document.querySelector("#usedPercent"),
  progressFill: document.querySelector("#progressFill"),
  progressHint: document.querySelector("#progressHint"),
  statusPill: document.querySelector("#statusPill"),
  categoryList: document.querySelector("#categoryList"),
  addCategoryButton: document.querySelector("#addCategoryButton"),
  categoryDialog: document.querySelector("#categoryDialog"),
  categoryForm: document.querySelector("#categoryForm"),
  categoryName: document.querySelector("#categoryName"),
  quickAddButton: document.querySelector("#quickAddButton"),
  itemDialog: document.querySelector("#itemDialog"),
  itemForm: document.querySelector("#itemForm"),
  itemDialogTitle: document.querySelector("#itemDialogTitle"),
  editingItemId: document.querySelector("#editingItemId"),
  itemCategory: document.querySelector("#itemCategory"),
  itemName: document.querySelector("#itemName"),
  itemAmount: document.querySelector("#itemAmount"),
  itemNote: document.querySelector("#itemNote"),
  deleteItemButton: document.querySelector("#deleteItemButton"),
  resetButton: document.querySelector("#resetButton"),
  confirmDialog: document.querySelector("#confirmDialog"),
  confirmTitle: document.querySelector("#confirmTitle"),
  confirmMessage: document.querySelector("#confirmMessage"),
  confirmAction: document.querySelector("#confirmAction"),
  toast: document.querySelector("#toast"),
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.categories)) return saved;
  } catch (error) {
    console.warn("无法读取已保存的数据", error);
  }
  return { budget: 0, categories: defaultCategories };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function currency(value) {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value || 0);
}

function categoryTotal(category) {
  return category.items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
}

function totalSpent() {
  return state.categories.reduce((sum, category) => sum + categoryTotal(category), 0);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function render() {
  const spent = totalSpent();
  const difference = state.budget - spent;
  const percent = state.budget > 0 ? (spent / state.budget) * 100 : 0;

  el.budgetDisplay.textContent = currency(state.budget);
  el.totalSpent.textContent = currency(spent);
  el.usedPercent.textContent = `${Math.round(percent)}%`;
  el.progressFill.style.width = `${Math.min(percent, 100)}%`;
  el.differenceLabel.textContent = difference >= 0 ? "剩余预算" : "已超出预算";
  el.differenceValue.textContent = currency(Math.abs(difference));
  el.differenceValue.classList.toggle("danger", difference < 0);

  const statusClass = state.budget === 0 ? "" : percent > 100 ? "over" : percent >= 85 ? "warning" : "safe";
  const statusText = state.budget === 0 ? "待设置" : percent > 100 ? "已超支" : percent >= 85 ? "接近上限" : "预算健康";
  el.statusPill.className = `status-pill ${statusClass}`;
  el.statusPill.textContent = statusText;
  el.progressFill.className = `progress-fill ${statusClass}`;
  el.progressHint.textContent =
    state.budget === 0
      ? "先设置预算，再开始记账"
      : percent > 100
        ? `超出 ${currency(spent - state.budget)}`
        : `还可使用 ${currency(difference)}`;

  el.itemCategory.innerHTML = state.categories
    .map((category) => `<option value="${category.id}">${escapeHtml(category.name)}</option>`)
    .join("");

  el.categoryList.innerHTML = state.categories
    .map((category) => {
      const total = categoryTotal(category);
      const items = category.items
        .map(
          (item) => `
            <div class="expense-row">
              <div>
                <h4>${escapeHtml(item.name)}</h4>
                <p>${escapeHtml(item.note || "未填写备注")}</p>
              </div>
              <span class="expense-amount">${currency(Number(item.amount))}</span>
              <button class="expense-menu" data-action="edit-item" data-category="${category.id}" data-item="${item.id}" aria-label="编辑明细">···</button>
            </div>`,
        )
        .join("");

      return `
        <article class="category-card ${category.expanded ? "expanded" : ""}" data-category="${category.id}">
          <button class="category-header" data-action="toggle-category">
            <span class="category-icon">${escapeHtml(category.icon)}</span>
            <span>
              <h3>${escapeHtml(category.name)}</h3>
              <p>${category.items.length} 笔明细</p>
            </span>
            <strong class="category-total">${currency(total)}</strong>
            <span class="chevron">⌄</span>
          </button>
          <div class="category-body">
            ${items || '<div class="empty-state">还没有明细，记下第一笔吧</div>'}
            <div class="category-actions">
              <button class="mini-button" data-action="add-item">＋ 添加明细</button>
              <button class="mini-button delete" data-action="delete-category" aria-label="删除分类">⌫</button>
            </div>
          </div>
        </article>`;
    })
    .join("");
}

function openBudgetDialog() {
  el.budgetInput.value = state.budget || "";
  el.budgetDialog.showModal();
  setTimeout(() => el.budgetInput.focus(), 80);
}

function openItemDialog(categoryId = state.categories[0]?.id, itemId = "") {
  if (!state.categories.length) {
    showToast("请先新建一个分类");
    el.categoryDialog.showModal();
    return;
  }

  el.itemForm.reset();
  el.editingItemId.value = itemId;
  el.itemDialogTitle.textContent = itemId ? "编辑花费明细" : "新增一笔花费";
  el.deleteItemButton.classList.toggle("visible", Boolean(itemId));
  el.itemCategory.value = categoryId;

  if (itemId) {
    const category = state.categories.find((entry) => entry.id === categoryId);
    const item = category?.items.find((entry) => entry.id === itemId);
    if (item) {
      el.itemName.value = item.name;
      el.itemAmount.value = item.amount;
      el.itemNote.value = item.note || "";
    }
  }

  el.itemDialog.showModal();
  setTimeout(() => el.itemName.focus(), 80);
}

function showConfirm(title, message, action) {
  el.confirmTitle.textContent = title;
  el.confirmMessage.textContent = message;
  pendingConfirmAction = action;
  el.confirmDialog.showModal();
}

function showToast(message) {
  clearTimeout(toastTimer);
  el.toast.textContent = message;
  el.toast.classList.add("show");
  toastTimer = setTimeout(() => el.toast.classList.remove("show"), 1800);
}

document.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", () => {
    button.closest("dialog")?.close("cancel");
  });
});

el.editBudgetButton.addEventListener("click", openBudgetDialog);

el.budgetForm.addEventListener("submit", (event) => {
  if (event.submitter?.value === "cancel") return;
  event.preventDefault();
  state.budget = Number(el.budgetInput.value) || 0;
  saveState();
  render();
  el.budgetDialog.close();
  showToast("预算已更新");
});

el.addCategoryButton.addEventListener("click", () => {
  el.categoryForm.reset();
  el.categoryDialog.showModal();
  setTimeout(() => el.categoryName.focus(), 80);
});

el.categoryForm.addEventListener("submit", (event) => {
  if (event.submitter?.value === "cancel") return;
  event.preventDefault();
  const name = el.categoryName.value.trim();
  if (!name) return;

  state.categories.push({
    id: crypto.randomUUID(),
    name,
    icon: name.slice(0, 1),
    expanded: true,
    items: [],
  });
  saveState();
  render();
  el.categoryDialog.close();
  showToast("分类已添加");
});

el.quickAddButton.addEventListener("click", () => openItemDialog());

el.itemForm.addEventListener("submit", (event) => {
  if (event.submitter?.value === "cancel") return;
  event.preventDefault();

  const targetCategoryId = el.itemCategory.value;
  const editingItemId = el.editingItemId.value;
  const newItem = {
    id: editingItemId || crypto.randomUUID(),
    name: el.itemName.value.trim(),
    amount: Number(el.itemAmount.value) || 0,
    note: el.itemNote.value.trim(),
  };

  if (editingItemId) {
    for (const category of state.categories) {
      category.items = category.items.filter((item) => item.id !== editingItemId);
    }
  }

  const targetCategory = state.categories.find((category) => category.id === targetCategoryId);
  targetCategory.items.push(newItem);
  targetCategory.expanded = true;
  saveState();
  render();
  el.itemDialog.close();
  showToast(editingItemId ? "明细已更新" : "花费已记入");
});

el.deleteItemButton.addEventListener("click", () => {
  const itemId = el.editingItemId.value;
  if (!itemId) return;
  const item = state.categories.flatMap((category) => category.items).find((entry) => entry.id === itemId);
  showConfirm("删除这笔明细？", `“${item?.name || "这笔花费"}”将被永久删除。`, () => {
    for (const category of state.categories) {
      category.items = category.items.filter((entry) => entry.id !== itemId);
    }
    saveState();
    render();
    el.itemDialog.close();
    showToast("明细已删除");
  });
});

el.categoryList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const card = button.closest("[data-category]");
  const categoryId = card?.dataset.category;
  const category = state.categories.find((entry) => entry.id === categoryId);
  if (!category) return;

  switch (button.dataset.action) {
    case "toggle-category":
      category.expanded = !category.expanded;
      saveState();
      render();
      break;
    case "add-item":
      openItemDialog(categoryId);
      break;
    case "edit-item":
      openItemDialog(categoryId, button.dataset.item);
      break;
    case "delete-category":
      showConfirm(
        "删除这个分类？",
        category.items.length ? `“${category.name}”及其中 ${category.items.length} 笔明细都会被删除。` : `“${category.name}”将从项目列表中移除。`,
        () => {
          state.categories = state.categories.filter((entry) => entry.id !== categoryId);
          saveState();
          render();
          showToast("分类已删除");
        },
      );
      break;
  }
});

el.confirmDialog.addEventListener("close", () => {
  if (el.confirmDialog.returnValue === "confirm" && pendingConfirmAction) {
    pendingConfirmAction();
  }
  pendingConfirmAction = null;
});

el.resetButton.addEventListener("click", () => {
  showConfirm("重置全部数据？", "预算、分类和所有花费明细都会被清空，且无法恢复。", () => {
    state = {
      budget: 0,
      categories: defaultCategories.map((category) => ({ ...category, id: crypto.randomUUID(), items: [] })),
    };
    saveState();
    render();
    showToast("已恢复初始状态");
  });
});

render();

if (!state.budget) {
  setTimeout(openBudgetDialog, 350);
}
