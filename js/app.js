import { createTodoStore } from "./todoStore.js";
import { createTodoUI } from "./todoUI.js";

/**
 * @typedef {"all" | "active" | "completed"} TodoFilter
 *
 * @typedef {Object} Todo
 * @property {string} id
 * @property {string} title
 * @property {boolean} completed
 * @property {string} [createdAt]
 * @property {string} [updatedAt]
 */

const STORAGE_KEY = "todo-app.todos.v1";
/** @type {TodoFilter} */
const DEFAULT_FILTER = "all";

/**
 * @param {unknown} value
 * @returns {TodoFilter}
 */
function normalizeFilter(value) {
  if (value === "active" || value === "completed" || value === "all") {
    return value;
  }
  return DEFAULT_FILTER;
}

/**
 * @param {Todo[]} todos
 * @param {TodoFilter} filter
 * @returns {Todo[]}
 */
function getVisibleTodos(todos, filter) {
  if (filter === "active") {
    return todos.filter((todo) => !todo.completed);
  }
  if (filter === "completed") {
    return todos.filter((todo) => todo.completed);
  }
  return todos;
}

/**
 * @param {Todo[]} todos
 * @returns {{ total: number, active: number, completed: number }}
 */
function getCounts(todos) {
  const completed = todos.reduce((count, todo) => count + (todo.completed ? 1 : 0), 0);
  return {
    total: todos.length,
    active: todos.length - completed,
    completed,
  };
}

/**
 * @param {unknown} ui
 * @param {string} message
 */
function reportUIError(ui, message) {
  if (ui && typeof ui === "object" && "showError" in ui && typeof ui.showError === "function") {
    ui.showError(message);
    return;
  }
  console.error(message);
}

/**
 * @param {unknown} error
 * @returns {string}
 */
function toErrorMessage(error) {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return "Unexpected error";
}

function bootstrap() {
  const store = createTodoStore({ storageKey: STORAGE_KEY });

  if (!store || typeof store.getTodos !== "function") {
    throw new TypeError("todoStore.js must expose a store with getTodos().");
  }

  /** @type {TodoFilter} */
  let currentFilter = DEFAULT_FILTER;
  /** @type {{ render: Function, showError?: Function } | null} */
  let ui = null;

  /**
   * @returns {void}
   */
  const render = () => {
    const allTodos = store.getTodos();
    const filter = normalizeFilter(currentFilter);
    const visibleTodos = getVisibleTodos(allTodos, filter);

    ui.render({
      todos: visibleTodos,
      allTodos,
      filter,
      counts: getCounts(allTodos),
    });
  };

  /**
   * @param {() => void} action
   * @param {string} fallbackMessage
   * @returns {void}
   */
  const runAction = (action, fallbackMessage) => {
    try {
      action();
      render();
    } catch (error) {
      console.error(error);
      reportUIError(ui, `${fallbackMessage} (${toErrorMessage(error)})`);
    }
  };

  ui = createTodoUI({
    onAddTodo: (title) =>
      runAction(() => {
        store.addTodo(title);
      }, "Could not add todo."),
    onToggleTodo: (id) =>
      runAction(() => {
        store.toggleTodo(id);
      }, "Could not update todo status."),
    onDeleteTodo: (id) =>
      runAction(() => {
        store.deleteTodo(id);
      }, "Could not delete todo."),
    onEditTodo: (id, title) =>
      runAction(() => {
        store.updateTodo(id, title);
      }, "Could not edit todo."),
    onClearCompleted: () =>
      runAction(() => {
        store.clearCompleted();
      }, "Could not clear completed todos."),
    onFilterChange: (filter) => {
      currentFilter = normalizeFilter(filter);
      render();
    },
  });

  if (!ui || typeof ui.render !== "function") {
    throw new TypeError("todoUI.js must expose a UI with render().");
  }

  render();
}

try {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
  } else {
    bootstrap();
  }
} catch (error) {
  console.error("Failed to initialize Todo app:", error);
}