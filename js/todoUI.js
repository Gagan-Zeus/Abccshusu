'use strict';

/**
 * @typedef {'all' | 'active' | 'completed'} TodoFilter
 */

/**
 * @typedef {Object} TodoItem
 * @property {string} id
 * @property {string} title
 * @property {boolean} completed
 * @property {string | number | Date} [createdAt]
 * @property {string | number | Date} [updatedAt]
 */

/**
 * @typedef {Object} TodoUIOptions
 * @property {HTMLFormElement | string} form
 * @property {HTMLInputElement | string} input
 * @property {HTMLElement | string} list
 * @property {HTMLElement | string} [count]
 * @property {HTMLElement | string} [filterContainer]
 * @property {HTMLButtonElement | string} [clearCompletedButton]
 * @property {HTMLElement | string} [errorContainer]
 * @property {(title: string) => (void | Promise<void>)} [onAddTodo]
 * @property {(id: string, completed: boolean) => (void | Promise<void>)} [onToggleTodo]
 * @property {(id: string) => (void | Promise<void>)} [onDeleteTodo]
 * @property {(id: string, title: string) => (void | Promise<void>)} [onEditTodo]
 * @property {(filter: TodoFilter) => (void | Promise<void>)} [onFilterChange]
 * @property {() => (void | Promise<void>)} [onClearCompleted]
 * @property {(message: string, error?: unknown) => void} [onError]
 */

const FILTERS = /** @type {const} */ (['all', 'active', 'completed']);

/**
 * @template {Element} T
 * @param {T | string | undefined} ref
 * @param {string} name
 * @returns {T | null}
 */
function resolveOptionalElement(ref, name) {
  if (!ref) return null;
  if (typeof ref === 'string') {
    const el = document.querySelector(ref);
    if (!el) {
      throw new Error(`Missing required DOM element for "${name}" selector: ${ref}`);
    }
    return /** @type {T} */ (el);
  }
  return ref;
}

/**
 * @template {Element} T
 * @param {T | string} ref
 * @param {string} name
 * @returns {T}
 */
function resolveElement(ref, name) {
  const resolved = resolveOptionalElement(ref, name);
  if (!resolved) {
    throw new Error(`Missing required DOM element for "${name}"`);
  }
  return resolved;
}

/**
 * @param {unknown} value
 * @returns {value is TodoFilter}
 */
function isValidFilter(value) {
  return typeof value === 'string' && FILTERS.includes(/** @type {TodoFilter} */ (value));
}

/**
 * @param {string} value
 * @returns {string}
 */
function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * @param {TodoItem[]} todos
 * @param {TodoFilter} filter
 * @returns {TodoItem[]}
 */
function applyFilter(todos, filter) {
  if (filter === 'active') return todos.filter((todo) => !todo.completed);
  if (filter === 'completed') return todos.filter((todo) => todo.completed);
  return todos;
}

/**
 * @param {TodoItem} todo
 * @returns {string}
 */
function renderTodoItem(todo) {
  const checkedAttr = todo.completed ? ' checked' : '';
  const completedClass = todo.completed ? ' is-complete' : '';
  const title = escapeHtml(todo.title);

  return `
    <li class="todo-item${completedClass}" data-id="${escapeHtml(todo.id)}">
      <label class="todo-check">
        <input type="checkbox" data-action="toggle" aria-label="Toggle todo"${checkedAttr}>
        <span class="todo-checkmark" aria-hidden="true"></span>
      </label>
      <div class="todo-content">
        <p class="todo-title" data-role="title">${title}</p>
        <input class="todo-edit-input" data-role="edit-input" type="text" value="${title}" maxlength="200" hidden>
      </div>
      <div class="todo-actions">
        <button type="button" data-action="edit" aria-label="Edit todo">Edit</button>
        <button type="button" data-action="save" aria-label="Save todo" hidden>Save</button>
        <button type="button" data-action="cancel" aria-label="Cancel edit" hidden>Cancel</button>
        <button type="button" data-action="delete" aria-label="Delete todo">Delete</button>
      </div>
    </li>
  `.trim();
}

/**
 * @param {HTMLElement} item
 * @param {boolean} editing
 */
function setEditingState(item, editing) {
  const titleEl = item.querySelector('[data-role="title"]');
  const inputEl = item.querySelector('[data-role="edit-input"]');
  const editBtn = item.querySelector('[data-action="edit"]');
  const saveBtn = item.querySelector('[data-action="save"]');
  const cancelBtn = item.querySelector('[data-action="cancel"]');

  if (!(titleEl instanceof HTMLElement) || !(inputEl instanceof HTMLInputElement)) return;
  if (!(editBtn instanceof HTMLButtonElement) || !(saveBtn instanceof HTMLButtonElement) || !(cancelBtn instanceof HTMLButtonElement)) return;

  item.classList.toggle('is-editing', editing);
  titleEl.hidden = editing;
  inputEl.hidden = !editing;
  editBtn.hidden = editing;
  saveBtn.hidden = !editing;
  cancelBtn.hidden = !editing;

  if (editing) {
    inputEl.focus();
    inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
  }
}

/**
 * @param {HTMLElement} item
 * @returns {string}
 */
function readEditValue(item) {
  const input = item.querySelector('[data-role="edit-input"]');
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('Unable to find editable input for todo item');
  }
  return input.value.trim();
}

/**
 * @param {TodoUIOptions} options
 */
export function createTodoUI(options) {
  const form = resolveElement(/** @type {HTMLFormElement | string} */ (options.form), 'form');
  const input = resolveElement(/** @type {HTMLInputElement | string} */ (options.input), 'input');
  const list = resolveElement(/** @type {HTMLElement | string} */ (options.list), 'list');
  const count = resolveOptionalElement(/** @type {HTMLElement | string | undefined} */ (options.count), 'count');
  const filterContainer = resolveOptionalElement(/** @type {HTMLElement | string | undefined} */ (options.filterContainer), 'filterContainer');
  const clearCompletedButton = resolveOptionalElement(/** @type {HTMLButtonElement | string | undefined} */ (options.clearCompletedButton), 'clearCompletedButton');
  const errorContainer = resolveOptionalElement(/** @type {HTMLElement | string | undefined} */ (options.errorContainer), 'errorContainer');

  if (!(form instanceof HTMLFormElement)) throw new Error('Expected "form" to be an HTMLFormElement');
  if (!(input instanceof HTMLInputElement)) throw new Error('Expected "input" to be an HTMLInputElement');
  if (!(list instanceof HTMLElement)) throw new Error('Expected "list" to be an HTMLElement');
  if (count && !(count instanceof HTMLElement)) throw new Error('Expected "count" to be an HTMLElement');
  if (filterContainer && !(filterContainer instanceof HTMLElement)) throw new Error('Expected "filterContainer" to be an HTMLElement');
  if (clearCompletedButton && !(clearCompletedButton instanceof HTMLButtonElement)) {
    throw new Error('Expected "clearCompletedButton" to be an HTMLButtonElement');
  }
  if (errorContainer && !(errorContainer instanceof HTMLElement)) throw new Error('Expected "errorContainer" to be an HTMLElement');

  /** @type {TodoItem[]} */
  let todos = [];
  /** @type {TodoFilter} */
  let currentFilter = 'all';
  let destroyed = false;

  /**
   * @param {string} message
   * @param {unknown} [error]
   */
  function reportError(message, error) {
    if (errorContainer) {
      errorContainer.textContent = message;
      errorContainer.hidden = false;
    }
    if (typeof options.onError === 'function') {
      options.onError(message, error);
    } else if (error) {
      console.error(message, error);
    } else {
      console.error(message);
    }
  }

  function clearError() {
    if (!errorContainer) return;
    errorContainer.textContent = '';
    errorContainer.hidden = true;
  }

  /**
   * @template T
   * @param {() => Promise<T> | T} action
   * @param {string} fallbackMessage
   * @returns {Promise<T | undefined>}
   */
  async function safeRun(action, fallbackMessage) {
    try {
      clearError();
      return await action();
    } catch (error) {
      reportError(fallbackMessage, error);
      return undefined;
    }
  }

  function refreshCount() {
    if (!count) return;
    const activeCount = todos.filter((todo) => !todo.completed).length;
    count.textContent = `${activeCount} ${activeCount === 1 ? 'item' : 'items'} left`;
  }

  function refreshFilterButtons() {
    if (!filterContainer) return;
    const buttons = filterContainer.querySelectorAll('[data-filter]');
    for (const node of buttons) {
      if (!(node instanceof HTMLElement)) continue;
      const value = node.getAttribute('data-filter');
      node.classList.toggle('is-active', value === currentFilter);
      node.setAttribute('aria-pressed', value === currentFilter ? 'true' : 'false');
    }
  }

  function render() {
    const visibleTodos = applyFilter(todos, currentFilter);

    if (visibleTodos.length === 0) {
      list.innerHTML = `
        <li class="todo-empty-state" aria-live="polite">
          No todos found.
        </li>
      `.trim();
    } else {
      list.innerHTML = visibleTodos.map(renderTodoItem).join('\n');
    }

    refreshCount();
    refreshFilterButtons();
  }

  /**
   * @param {TodoFilter} filter
   */
  async function setFilter(filter) {
    if (!isValidFilter(filter)) {
      reportError(`Invalid filter: ${String(filter)}`);
      return;
    }

    currentFilter = filter;
    render();

    if (typeof options.onFilterChange === 'function') {
      await safeRun(
        () => options.onFilterChange(/** @type {TodoFilter} */ (filter)),
        'Unable to update filter.'
      );
    }
  }

  /**
   * @param {SubmitEvent} event
   */
  async function onFormSubmit(event) {
    event.preventDefault();
    const title = input.value.trim();

    if (!title) {
      reportError('Todo title cannot be empty.');
      input.focus();
      return;
    }

    if (title.length > 200) {
      reportError('Todo title must be 200 characters or less.');
      input.focus();
      return;
    }

    const result = await safeRun(async () => {
      if (typeof options.onAddTodo === 'function') {
        await options.onAddTodo(title);
      }
      input.value = '';
      input.focus();
    }, 'Unable to add todo.');

    if (result !== undefined) clearError();
  }

  /**
   * @param {Event} event
   */
  async function onListChange(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.getAttribute('data-action') !== 'toggle') return;

    const item = target.closest('.todo-item');
    if (!(item instanceof HTMLElement)) return;
    const id = item.dataset.id;
    if (!id) {
      reportError('Unable to toggle todo: missing id.');
      return;
    }

    await safeRun(async () => {
      if (typeof options.onToggleTodo === 'function') {
        await options.onToggleTodo(id, target.checked);
      }
    }, 'Unable to toggle todo.');
  }

  /**
   * @param {MouseEvent} event
   */
  async function onListClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const actionButton = target.closest('[data-action]');
    if (!(actionButton instanceof HTMLElement)) return;

    const item = actionButton.closest('.todo-item');
    if (!(item instanceof HTMLElement)) return;

    const id = item.dataset.id;
    if (!id) {
      reportError('Todo action failed: missing id.');
      return;
    }

    const action = actionButton.getAttribute('data-action');

    if (action === 'delete') {
      await safeRun(async () => {
        if (typeof options.onDeleteTodo === 'function') {
          await options.onDeleteTodo(id);
        }
      }, 'Unable to delete todo.');
      return;
    }

    if (action === 'edit') {
      setEditingState(item, true);
      return;
    }

    if (action === 'cancel') {
      const inputEl = item.querySelector('[data-role="edit-input"]');
      const titleEl = item.querySelector('[data-role="title"]');
      if (inputEl instanceof HTMLInputElement && titleEl instanceof HTMLElement) {
        inputEl.value = titleEl.textContent || '';
      }
      setEditingState(item, false);
      return;
    }

    if (action === 'save') {
      const nextTitle = readEditValue(item);
      if (!nextTitle) {
        reportError('Todo title cannot be empty.');
        return;
      }

      if (nextTitle.length > 200) {
        reportError('Todo title must be 200 characters or less.');
        return;
      }

      await safeRun(async () => {
        if (typeof options.onEditTodo === 'function') {
          await options.onEditTodo(id, nextTitle);
        }
        setEditingState(item, false);
      }, 'Unable to save todo changes.');
    }
  }

  /**
   * @param {KeyboardEvent} event
   */
  async function onListKeyDown(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.getAttribute('data-role') !== 'edit-input') return;

    const item = target.closest('.todo-item');
    if (!(item instanceof HTMLElement)) return;
    const id = item.dataset.id;
    if (!id) {
      reportError('Todo edit failed: missing id.');
      return;
    }

    if (event.key === 'Escape') {
      const titleEl = item.querySelector('[data-role="title"]');
      target.value = titleEl?.textContent || '';
      setEditingState(item, false);
      return;
    }

    if (event.key !== 'Enter') return;

    event.preventDefault();
    const nextTitle = target.value.trim();

    if (!nextTitle) {
      reportError('Todo title cannot be empty.');
      return;
    }

    if (nextTitle.length > 200) {
      reportError('Todo title must be 200 characters or less.');
      return;
    }

    await safeRun(async () => {
      if (typeof options.onEditTodo === 'function') {
        await options.onEditTodo(id, nextTitle);
      }
      setEditingState(item, false);
    }, 'Unable to save todo changes.');
  }

  /**
   * @param {MouseEvent} event
   */
  async function onFilterClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest('[data-filter]');
    if (!(button instanceof HTMLElement)) return;

    const filter = button.getAttribute('data-filter');
    if (!isValidFilter(filter)) {
      reportError(`Invalid filter selected: ${String(filter)}`);
      return;
    }

    await setFilter(filter);
  }

  async function onClearCompletedClick() {
    await safeRun(async () => {
      if (typeof options.onClearCompleted === 'function') {
        await options.onClearCompleted();
      }
    }, 'Unable to clear completed todos.');
  }

  function bindEvents() {
    form.addEventListener('submit', onFormSubmit);
    list.addEventListener('change', onListChange);
    list.addEventListener('click', onListClick);
    list.addEventListener('keydown', onListKeyDown);

    if (filterContainer) {
      filterContainer.addEventListener('click', onFilterClick);
    }

    if (clearCompletedButton) {
      clearCompletedButton.addEventListener('click', onClearCompletedClick);
    }
  }

  function unbindEvents() {
    form.removeEventListener('submit', onFormSubmit);
    list.removeEventListener('change', onListChange);
    list.removeEventListener('click', onListClick);
    list.removeEventListener('keydown', onListKeyDown);

    if (filterContainer) {
      filterContainer.removeEventListener('click', onFilterClick);
    }

    if (clearCompletedButton) {
      clearCompletedButton.removeEventListener('click', onClearCompletedClick);
    }
  }

  bindEvents();
  render();

  return {
    /**
     * @param {TodoItem[]} nextTodos
     */
    setTodos(nextTodos) {
      if (destroyed) throw new Error('Cannot set todos on destroyed UI.');
      if (!Array.isArray(nextTodos)) {
        throw new TypeError('Expected todos to be an array.');
      }

      todos = nextTodos.map((todo) => {
        if (!todo || typeof todo !== 'object') {
          throw new TypeError('Each todo must be an object.');
        }
        if (typeof todo.id !== 'string' || todo.id.trim() === '') {
          throw new TypeError('Todo id must be a non-empty string.');
        }
        if (typeof todo.title !== 'string') {
          throw new TypeError('Todo title must be a string.');
        }
        if (typeof todo.completed !== 'boolean') {
          throw new TypeError('Todo completed must be a boolean.');
        }

        return {
          id: todo.id,
          title: todo.title,
          completed: todo.completed,
          createdAt: todo.createdAt,
          updatedAt: todo.updatedAt
        };
      });

      render();
    },

    /**
     * @returns {TodoFilter}
     */
    getFilter() {
      return currentFilter;
    },

    /**
     * @param {TodoFilter} filter
     * @returns {Promise<void>}
     */
    async setFilter(filter) {
      if (destroyed) throw new Error('Cannot set filter on destroyed UI.');
      await setFilter(filter);
    },

    focusInput() {
      if (destroyed) throw new Error('Cannot focus input on destroyed UI.');
      input.focus();
    },

    showError(message) {
      if (destroyed) throw new Error('Cannot show error on destroyed UI.');
      reportError(message);
    },

    clearError() {
      if (destroyed) throw new Error('Cannot clear error on destroyed UI.');
      clearError();
    },

    destroy() {
      if (destroyed) return;
      unbindEvents();
      destroyed = true;
    }
  };
}