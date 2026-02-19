'use strict';

// ===== STATE =====
const DEFAULT_CATEGORIES = [
  { id: 'work',     name: '仕事',     icon: '💼', color: '#6366f1' },
  { id: 'personal', name: '個人',     icon: '🏠', color: '#10b981' },
  { id: 'shopping', name: '買い物',   icon: '🛒', color: '#f59e0b' },
  { id: 'health',   name: '健康',     icon: '💪', color: '#ef4444' },
];

const EMOJIS = ['📁','📌','⭐','🎯','💡','🔑','📚','🎨','🚀','🏆','🔔','💬','📊','🛠️','🌟'];
const COLORS = ['#6366f1','#8b5cf6','#ec4899','#ef4444','#f59e0b','#10b981','#06b6d4','#3b82f6','#84cc16','#f97316'];

let state = {
  tasks: [],
  categories: [],
  activeFilter: 'all',
  searchQuery: '',
  sortBy: 'created',
  editingTaskId: null,
  deletingTaskId: null,
  subtasks: [],           // temp for modal
  selectedEmoji: EMOJIS[0],
  selectedColor: COLORS[0],
};

// ===== STORAGE =====
function saveToStorage() {
  localStorage.setItem('todo_tasks', JSON.stringify(state.tasks));
  localStorage.setItem('todo_categories', JSON.stringify(state.categories));
}

function loadFromStorage() {
  try {
    const t = localStorage.getItem('todo_tasks');
    const c = localStorage.getItem('todo_categories');
    state.tasks = t ? JSON.parse(t) : [];
    state.categories = c ? JSON.parse(c) : [...DEFAULT_CATEGORIES];
  } catch {
    state.tasks = [];
    state.categories = [...DEFAULT_CATEGORIES];
  }
}

// ===== HELPERS =====
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + 'T00:00:00');
  const t = today();
  if (dateStr === t) return '今日';
  const diff = Math.floor((new Date(dateStr) - new Date(t)) / 86400000);
  if (diff === 1) return '明日';
  if (diff === -1) return '昨日';
  return d.toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' });
}

function isOverdue(task) {
  if (!task.dueDate || task.completed) return false;
  return task.dueDate < today();
}

function isDueToday(task) {
  if (!task.dueDate || task.completed) return false;
  return task.dueDate === today();
}

function getCategoryById(id) {
  return state.categories.find(c => c.id === id) || null;
}

// ===== FILTER & SORT =====
function getFilteredTasks() {
  let tasks = [...state.tasks];

  // Search
  if (state.searchQuery) {
    const q = state.searchQuery.toLowerCase();
    tasks = tasks.filter(t =>
      t.title.toLowerCase().includes(q) ||
      (t.note && t.note.toLowerCase().includes(q)) ||
      (t.tags && t.tags.some(tag => tag.toLowerCase().includes(q)))
    );
  }

  // Filter
  const f = state.activeFilter;
  if (f === 'completed') {
    tasks = tasks.filter(t => t.completed);
  } else if (f === 'all') {
    tasks = tasks.filter(t => !t.completed);
  } else if (f === 'today') {
    tasks = tasks.filter(t => !t.completed && isDueToday(t));
  } else if (f === 'upcoming') {
    tasks = tasks.filter(t => !t.completed && t.dueDate && t.dueDate > today());
  } else if (f === 'overdue') {
    tasks = tasks.filter(t => !t.completed && isOverdue(t));
  } else if (f === 'priority-high') {
    tasks = tasks.filter(t => !t.completed && t.priority === 'high');
  } else if (f === 'priority-medium') {
    tasks = tasks.filter(t => !t.completed && t.priority === 'medium');
  } else if (f === 'priority-low') {
    tasks = tasks.filter(t => !t.completed && t.priority === 'low');
  } else if (f.startsWith('cat-')) {
    const catId = f.slice(4);
    tasks = tasks.filter(t => !t.completed && t.categoryId === catId);
  }

  // Sort
  const priorityOrder = { high: 0, medium: 1, low: 2 };
  tasks.sort((a, b) => {
    if (state.sortBy === 'priority') {
      return (priorityOrder[a.priority] ?? 1) - (priorityOrder[b.priority] ?? 1);
    }
    if (state.sortBy === 'due') {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    }
    if (state.sortBy === 'title') {
      return a.title.localeCompare(b.title, 'ja');
    }
    // created (default)
    return b.createdAt - a.createdAt;
  });

  return tasks;
}

// ===== BADGE COUNTS =====
function getCounts() {
  const incomplete = state.tasks.filter(t => !t.completed);
  return {
    all: incomplete.length,
    today: incomplete.filter(t => isDueToday(t)).length,
    upcoming: incomplete.filter(t => t.dueDate && t.dueDate > today()).length,
    overdue: incomplete.filter(t => isOverdue(t)).length,
    completed: state.tasks.filter(t => t.completed).length,
    'priority-high': incomplete.filter(t => t.priority === 'high').length,
    'priority-medium': incomplete.filter(t => t.priority === 'medium').length,
    'priority-low': incomplete.filter(t => t.priority === 'low').length,
  };
}

function getCategoryCount(catId) {
  return state.tasks.filter(t => !t.completed && t.categoryId === catId).length;
}

// ===== RENDER =====
function render() {
  renderBadges();
  renderSidebar();
  renderTaskList();
  renderProgress();
}

function renderBadges() {
  const counts = getCounts();
  for (const [key, val] of Object.entries(counts)) {
    const el = document.getElementById(`badge-${key}`);
    if (el) el.textContent = val;
  }
}

function renderSidebar() {
  const list = document.getElementById('categoryList');
  list.innerHTML = '';
  state.categories.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'category-nav-item' + (state.activeFilter === `cat-${cat.id}` ? ' active' : '');
    btn.dataset.filter = `cat-${cat.id}`;
    btn.innerHTML = `
      <span>${cat.icon}</span>
      <span style="flex:1">${cat.name}</span>
      <span class="badge">${getCategoryCount(cat.id)}</span>
    `;
    btn.addEventListener('click', () => setFilter(`cat-${cat.id}`));
    list.appendChild(btn);
  });
}

function renderProgress() {
  const todayTasks = state.tasks.filter(t => isDueToday(t) || t.dueDate === today());
  const done = todayTasks.filter(t => t.completed).length;
  const pct = todayTasks.length === 0 ? 0 : Math.round((done / todayTasks.length) * 100);
  document.getElementById('progressFill').style.width = pct + '%';
  document.getElementById('progressText').textContent = pct + '%';
}

function renderTaskList() {
  const container = document.getElementById('taskList');
  const emptyState = document.getElementById('emptyState');
  const tasks = getFilteredTasks();

  // Task count
  const total = state.tasks.filter(t => state.activeFilter === 'completed' ? t.completed : !t.completed).length;
  document.getElementById('taskCount').textContent = tasks.length + ' 件';

  // View title
  const titles = {
    all: 'すべてのタスク',
    today: '今日のタスク',
    upcoming: '予定のタスク',
    overdue: '期限切れ',
    completed: '完了済み',
    'priority-high': '優先度：高',
    'priority-medium': '優先度：中',
    'priority-low': '優先度：低',
  };
  if (state.activeFilter.startsWith('cat-')) {
    const cat = getCategoryById(state.activeFilter.slice(4));
    document.getElementById('viewTitle').textContent = cat ? `${cat.icon} ${cat.name}` : 'カテゴリ';
  } else {
    document.getElementById('viewTitle').textContent = titles[state.activeFilter] || 'タスク';
  }

  // Remove old task items
  Array.from(container.querySelectorAll('.task-item, .section-header')).forEach(el => el.remove());

  if (tasks.length === 0) {
    emptyState.style.display = 'flex';
    return;
  }
  emptyState.style.display = 'none';

  tasks.forEach(task => {
    container.appendChild(createTaskElement(task));
  });
}

function createTaskElement(task) {
  const div = document.createElement('div');
  div.className = `task-item priority-${task.priority}` + (task.completed ? ' completed-task' : '');
  div.dataset.id = task.id;
  div.draggable = true;

  // Check
  const check = document.createElement('button');
  check.className = 'task-check' + (task.completed ? ' checked' : '');
  check.title = task.completed ? '未完了に戻す' : '完了にする';
  check.innerHTML = task.completed ? '✓' : '';
  check.addEventListener('click', () => toggleComplete(task.id));

  // Content
  const content = document.createElement('div');
  content.className = 'task-content';

  const title = document.createElement('div');
  title.className = 'task-title';
  title.textContent = task.title;

  content.appendChild(title);

  if (task.note) {
    const note = document.createElement('div');
    note.className = 'task-note';
    note.textContent = task.note;
    content.appendChild(note);
  }

  // Subtask progress
  if (task.subtasks && task.subtasks.length > 0) {
    const done = task.subtasks.filter(s => s.done).length;
    const total = task.subtasks.length;
    const pct = Math.round((done / total) * 100);
    const sp = document.createElement('div');
    sp.className = 'subtask-progress';
    sp.innerHTML = `
      <div class="subtask-mini-bar">
        <div class="subtask-mini-fill" style="width:${pct}%"></div>
      </div>
      <span>${done}/${total}</span>
    `;
    content.appendChild(sp);
  }

  // Meta
  const meta = document.createElement('div');
  meta.className = 'task-meta';

  // Priority chip
  const prLabels = { high: '🔴 高', medium: '🟡 中', low: '🟢 低' };
  const prChip = document.createElement('span');
  prChip.className = `meta-chip priority-${task.priority}`;
  prChip.textContent = prLabels[task.priority] || '';
  meta.appendChild(prChip);

  // Category chip
  if (task.categoryId) {
    const cat = getCategoryById(task.categoryId);
    if (cat) {
      const catChip = document.createElement('span');
      catChip.className = 'meta-chip category-chip';
      catChip.style.background = cat.color + '22';
      catChip.style.color = cat.color;
      catChip.textContent = `${cat.icon} ${cat.name}`;
      meta.appendChild(catChip);
    }
  }

  // Due date chip
  if (task.dueDate) {
    const dateChip = document.createElement('span');
    const over = isOverdue(task);
    const todays = isDueToday(task);
    dateChip.className = 'meta-chip due' + (over ? ' overdue' : '') + (todays ? ' due-today' : '');
    dateChip.textContent = (over ? '⚠️ ' : '📅 ') + formatDate(task.dueDate) + (task.dueTime ? ' ' + task.dueTime : '');
    meta.appendChild(dateChip);
  }

  // Tags
  if (task.tags && task.tags.length) {
    task.tags.slice(0, 3).forEach(tag => {
      const t = document.createElement('span');
      t.className = 'meta-chip tag';
      t.textContent = '#' + tag;
      meta.appendChild(t);
    });
  }

  content.appendChild(meta);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const editBtn = document.createElement('button');
  editBtn.className = 'action-btn';
  editBtn.title = '編集';
  editBtn.textContent = '✏️';
  editBtn.addEventListener('click', (e) => { e.stopPropagation(); openEditModal(task.id); });

  const delBtn = document.createElement('button');
  delBtn.className = 'action-btn danger';
  delBtn.title = '削除';
  delBtn.textContent = '🗑️';
  delBtn.addEventListener('click', (e) => { e.stopPropagation(); openDeleteConfirm(task.id); });

  actions.appendChild(editBtn);
  actions.appendChild(delBtn);

  div.appendChild(check);
  div.appendChild(content);
  div.appendChild(actions);

  // Drag & drop
  div.addEventListener('dragstart', onDragStart);
  div.addEventListener('dragover', onDragOver);
  div.addEventListener('drop', onDrop);
  div.addEventListener('dragend', onDragEnd);

  return div;
}

// ===== DRAG & DROP =====
let dragId = null;

function onDragStart(e) {
  dragId = e.currentTarget.dataset.id;
  e.currentTarget.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
}
function onDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  document.querySelectorAll('.task-item').forEach(el => el.classList.remove('drag-over'));
  e.currentTarget.classList.add('drag-over');
}
function onDrop(e) {
  e.preventDefault();
  const targetId = e.currentTarget.dataset.id;
  if (dragId && targetId && dragId !== targetId) {
    const from = state.tasks.findIndex(t => t.id === dragId);
    const to = state.tasks.findIndex(t => t.id === targetId);
    if (from !== -1 && to !== -1) {
      const [item] = state.tasks.splice(from, 1);
      state.tasks.splice(to, 0, item);
      saveToStorage();
      render();
    }
  }
}
function onDragEnd(e) {
  e.currentTarget.classList.remove('dragging');
  document.querySelectorAll('.task-item').forEach(el => el.classList.remove('drag-over'));
  dragId = null;
}

// ===== ACTIONS =====
function toggleComplete(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  task.completed = !task.completed;
  task.completedAt = task.completed ? Date.now() : null;
  saveToStorage();
  render();
  showToast(task.completed ? '✅ タスクを完了しました' : '↩️ 未完了に戻しました', 'success');
}

function deleteTask(id) {
  state.tasks = state.tasks.filter(t => t.id !== id);
  saveToStorage();
  render();
  showToast('🗑️ タスクを削除しました', 'info');
}

function setFilter(f) {
  state.activeFilter = f;
  // Update nav active
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === f);
  });
  document.querySelectorAll('.category-nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === f);
  });
  render();
}

// ===== QUICK ADD =====
document.getElementById('quickAddInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const val = e.target.value.trim();
    if (!val) return;
    addTask({ title: val });
    e.target.value = '';
  }
});

document.querySelector('.quick-add-icon').addEventListener('click', () => {
  const input = document.getElementById('quickAddInput');
  const val = input.value.trim();
  if (val) {
    addTask({ title: val });
    input.value = '';
  } else {
    input.focus();
  }
});

function addTask(data) {
  const task = {
    id: uid(),
    title: data.title,
    note: data.note || '',
    priority: data.priority || 'medium',
    categoryId: data.categoryId || '',
    dueDate: data.dueDate || '',
    dueTime: data.dueTime || '',
    tags: data.tags || [],
    subtasks: data.subtasks || [],
    completed: false,
    createdAt: Date.now(),
    completedAt: null,
  };
  state.tasks.unshift(task);
  saveToStorage();
  render();
  showToast('➕ タスクを追加しました', 'success');
}

function updateTask(id, data) {
  const idx = state.tasks.findIndex(t => t.id === id);
  if (idx === -1) return;
  state.tasks[idx] = { ...state.tasks[idx], ...data };
  saveToStorage();
  render();
  showToast('✏️ タスクを更新しました', 'info');
}

// ===== MODAL =====
const modalOverlay = document.getElementById('modalOverlay');
const modal = document.getElementById('modal');

function openAddModal() {
  state.editingTaskId = null;
  state.subtasks = [];
  document.getElementById('modalTitle').textContent = 'タスクを追加';
  document.getElementById('taskTitle').value = '';
  document.getElementById('taskNote').value = '';
  document.getElementById('taskPriority').value = 'medium';
  document.getElementById('taskCategory').value = '';
  document.getElementById('taskDueDate').value = '';
  document.getElementById('taskDueTime').value = '';
  document.getElementById('taskTags').value = '';
  refreshCategorySelect();
  renderSubtaskList();
  modalOverlay.classList.add('open');
  document.getElementById('taskTitle').focus();
}

function openEditModal(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  state.editingTaskId = id;
  state.subtasks = task.subtasks ? [...task.subtasks] : [];
  document.getElementById('modalTitle').textContent = 'タスクを編集';
  document.getElementById('taskTitle').value = task.title;
  document.getElementById('taskNote').value = task.note || '';
  document.getElementById('taskPriority').value = task.priority || 'medium';
  document.getElementById('taskDueDate').value = task.dueDate || '';
  document.getElementById('taskDueTime').value = task.dueTime || '';
  document.getElementById('taskTags').value = (task.tags || []).join(', ');
  refreshCategorySelect();
  document.getElementById('taskCategory').value = task.categoryId || '';
  renderSubtaskList();
  modalOverlay.classList.add('open');
  document.getElementById('taskTitle').focus();
}

function closeModal() {
  modalOverlay.classList.remove('open');
  state.editingTaskId = null;
  state.subtasks = [];
}

function refreshCategorySelect() {
  const sel = document.getElementById('taskCategory');
  sel.innerHTML = '<option value="">なし</option>';
  state.categories.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat.id;
    opt.textContent = `${cat.icon} ${cat.name}`;
    sel.appendChild(opt);
  });
}

document.getElementById('openModalBtn').addEventListener('click', openAddModal);
document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('cancelBtn').addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });

document.getElementById('saveTaskBtn').addEventListener('click', () => {
  const title = document.getElementById('taskTitle').value.trim();
  if (!title) {
    document.getElementById('taskTitle').focus();
    showToast('⚠️ タイトルを入力してください', 'error');
    return;
  }
  const data = {
    title,
    note: document.getElementById('taskNote').value.trim(),
    priority: document.getElementById('taskPriority').value,
    categoryId: document.getElementById('taskCategory').value,
    dueDate: document.getElementById('taskDueDate').value,
    dueTime: document.getElementById('taskDueTime').value,
    tags: document.getElementById('taskTags').value.split(',').map(s => s.trim()).filter(Boolean),
    subtasks: [...state.subtasks],
  };
  if (state.editingTaskId) {
    updateTask(state.editingTaskId, data);
  } else {
    addTask(data);
  }
  closeModal();
});

// Ctrl+Enter to save
modal.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    document.getElementById('saveTaskBtn').click();
  }
  if (e.key === 'Escape') closeModal();
});

// ===== SUBTASKS =====
document.getElementById('addSubtaskBtn').addEventListener('click', () => {
  const inp = document.getElementById('subtaskInput');
  const val = inp.value.trim();
  if (!val) return;
  state.subtasks.push({ id: uid(), text: val, done: false });
  inp.value = '';
  renderSubtaskList();
});

document.getElementById('subtaskInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    document.getElementById('addSubtaskBtn').click();
  }
});

function renderSubtaskList() {
  const ul = document.getElementById('subtaskList');
  ul.innerHTML = '';
  state.subtasks.forEach((st, i) => {
    const li = document.createElement('li');
    li.className = 'subtask-item';

    const chk = document.createElement('button');
    chk.className = 'subtask-check' + (st.done ? ' checked' : '');
    chk.textContent = st.done ? '✓' : '';
    chk.addEventListener('click', () => {
      state.subtasks[i].done = !state.subtasks[i].done;
      renderSubtaskList();
    });

    const txt = document.createElement('span');
    txt.className = 'subtask-text' + (st.done ? ' done' : '');
    txt.textContent = st.text;

    const del = document.createElement('button');
    del.className = 'subtask-remove';
    del.textContent = '×';
    del.addEventListener('click', () => {
      state.subtasks.splice(i, 1);
      renderSubtaskList();
    });

    li.appendChild(chk);
    li.appendChild(txt);
    li.appendChild(del);
    ul.appendChild(li);
  });
}

// ===== DELETE CONFIRM =====
const deleteModalOverlay = document.getElementById('deleteModalOverlay');

function openDeleteConfirm(id) {
  state.deletingTaskId = id;
  deleteModalOverlay.classList.add('open');
}

function closeDeleteModal() {
  deleteModalOverlay.classList.remove('open');
  state.deletingTaskId = null;
}

document.getElementById('deleteModalClose').addEventListener('click', closeDeleteModal);
document.getElementById('cancelDeleteBtn').addEventListener('click', closeDeleteModal);
deleteModalOverlay.addEventListener('click', (e) => { if (e.target === deleteModalOverlay) closeDeleteModal(); });
document.getElementById('confirmDeleteBtn').addEventListener('click', () => {
  if (state.deletingTaskId) {
    deleteTask(state.deletingTaskId);
    closeDeleteModal();
  }
});

// ===== CATEGORY MODAL =====
const categoryModalOverlay = document.getElementById('categoryModalOverlay');

function openCategoryModal() {
  state.selectedEmoji = EMOJIS[0];
  state.selectedColor = COLORS[0];
  document.getElementById('categoryName').value = '';
  renderEmojiPicker();
  renderColorPicker();
  categoryModalOverlay.classList.add('open');
  document.getElementById('categoryName').focus();
}

function closeCategoryModal() {
  categoryModalOverlay.classList.remove('open');
}

document.getElementById('addCategoryBtn').addEventListener('click', openCategoryModal);
document.getElementById('categoryModalClose').addEventListener('click', closeCategoryModal);
document.getElementById('cancelCategoryBtn').addEventListener('click', closeCategoryModal);
categoryModalOverlay.addEventListener('click', (e) => { if (e.target === categoryModalOverlay) closeCategoryModal(); });

document.getElementById('saveCategoryBtn').addEventListener('click', () => {
  const name = document.getElementById('categoryName').value.trim();
  if (!name) {
    showToast('⚠️ カテゴリ名を入力してください', 'error');
    return;
  }
  const cat = {
    id: uid(),
    name,
    icon: state.selectedEmoji,
    color: state.selectedColor,
  };
  state.categories.push(cat);
  saveToStorage();
  render();
  closeCategoryModal();
  showToast('📁 カテゴリを追加しました', 'success');
});

function renderEmojiPicker() {
  const picker = document.getElementById('emojiPicker');
  picker.innerHTML = '';
  EMOJIS.forEach(em => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'emoji-btn' + (em === state.selectedEmoji ? ' selected' : '');
    btn.textContent = em;
    btn.addEventListener('click', () => {
      state.selectedEmoji = em;
      renderEmojiPicker();
    });
    picker.appendChild(btn);
  });
}

function renderColorPicker() {
  const picker = document.getElementById('colorPicker');
  picker.innerHTML = '';
  COLORS.forEach(col => {
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'color-swatch' + (col === state.selectedColor ? ' selected' : '');
    sw.style.background = col;
    sw.addEventListener('click', () => {
      state.selectedColor = col;
      renderColorPicker();
    });
    picker.appendChild(sw);
  });
}

// ===== THEME TOGGLE =====
const themeToggle = document.getElementById('themeToggle');
let isDark = localStorage.getItem('todo_theme') === 'dark';

function applyTheme() {
  document.body.dataset.theme = isDark ? 'dark' : 'light';
  themeToggle.textContent = isDark ? '☀️' : '🌙';
  localStorage.setItem('todo_theme', isDark ? 'dark' : 'light');
}

themeToggle.addEventListener('click', () => {
  isDark = !isDark;
  applyTheme();
});

// ===== SEARCH & SORT =====
document.getElementById('searchInput').addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  renderTaskList();
});

document.getElementById('sortSelect').addEventListener('change', (e) => {
  state.sortBy = e.target.value;
  render();
});

// ===== NAV ITEMS =====
document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => setFilter(btn.dataset.filter));
});

// ===== TOAST =====
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => toast.classList.add('show'));
  });
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 2800);
}

// ===== KEYBOARD SHORTCUTS =====
document.addEventListener('keydown', (e) => {
  // N: new task (when not in input)
  if (e.key === 'n' && !e.ctrlKey && !e.metaKey && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
    document.getElementById('quickAddInput').focus();
    e.preventDefault();
  }
  // Escape: close modals
  if (e.key === 'Escape') {
    if (modalOverlay.classList.contains('open')) closeModal();
    if (categoryModalOverlay.classList.contains('open')) closeCategoryModal();
    if (deleteModalOverlay.classList.contains('open')) closeDeleteModal();
  }
});

// ===== INIT =====
function init() {
  applyTheme();
  loadFromStorage();
  render();
}

init();
