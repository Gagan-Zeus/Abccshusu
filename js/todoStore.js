'use strict';

/**
 * @typedef {Object} Todo
 * @property {string} id
 * @property {string} title
 * @property {boolean} completed
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} TodoUpdates
 * @property {string} [title]
 * @property {boolean} [completed]
 */

export const STORAGE_KEY = 'todo-app.todos.v1';

class TodoStoreError extends Error {
  /**
   * @param {string} message
   * @param {unknown} [cause]
   */
  constructor(message, cause) {
    super(message);
    this.name = 'TodoStoreError';
    if (cause !== undefined) {
      /** @type {unknown} */
      this.cause = cause;
    }
  }
}

class TodoValidationError extends TodoStoreError {
  /**
   * @param {string} message
   */
  constructor(message) {
    super(message);
    this.name = 'TodoValidationError';
  }
}

/** @type {Todo[]} */
let memoryTodos = [];

/**
 * @returns {boolean}
 */
function hasLocalStorage() {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

/**
 * @returns {string}
 */
function nowIso() {
  return new Date().toISOString();
}

/**
 * @param {string} value
 * @param {string} fieldName
 * @returns {string}
 */
function requireNonEmptyString(value, fieldName) {
  if (typeof value !== 'string') {
    throw new TodoValidationError(`${fieldName} must be a string.`);
  }

  const trimmed = value.trim();
  if (!trimmed) {
    throw new TodoValidationError(`${fieldName} cannot be empty.`);
  }

  return trimmed;
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function safeIsoDate(value) {
  if (typeof value === 'string') {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }
  return nowIso();
}

/**
 * @returns {string}
 */
function createTodoId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `todo_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * @param {unknown} candidate
 * @returns {Todo}
 */
function normalizeTodo(candidate) {
  if (!isObject(candidate)) {
    throw new TodoValidationError('Todo must be an object.');
  }

  const id = requireNonEmptyString(String(candidate.id ?? ''), 'Todo id');
  const title = requireNonEmptyString(String(candidate.title ?? ''), 'Todo title');
  const completed = Boolean(candidate.completed);
  const createdAt = safeIsoDate(candidate.createdAt);
  const updatedAt = safeIsoDate(candidate.updatedAt);

  return { id, title, completed, createdAt, updatedAt };
}

/**
 * @returns {Todo[]}
 */
function readFromStorage() {
  if (!hasLocalStorage()) {
    return [...memoryTodos];
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new TodoStoreError('Stored todo data is malformed.');
    }

    /** @type {Todo[]} */
    const validTodos = [];
    for (const item of parsed) {
      try {
        validTodos.push(normalizeTodo(item));
      } catch (error) {
        console.warn('Skipping invalid todo record:', error);
      }
    }

    return validTodos;
  } catch (error) {
    throw new TodoStoreError('Failed to read todos from storage.', error);
  }
}

/**
 * @param {Todo[]} todos
 * @returns {void}
 */
function writeToStorage(todos) {
  const normalized = todos.map(normalizeTodo);
  memoryTodos = [...normalized];

  if (!hasLocalStorage()) {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch (error) {
    throw new TodoStoreError('Failed to persist todos to storage.', error);
  }
}

/**
 * @returns {Todo[]}
 */
export function getTodos() {
  return readFromStorage();
}

/**
 * @param {string} title
 * @returns {Todo}
 */
export function addTodo(title) {
  const cleanTitle = requireNonEmptyString(title, 'Todo title');
  const timestamp = nowIso();

  const newTodo = normalizeTodo({
    id: createTodoId(),
    title: cleanTitle,
    completed: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const todos = readFromStorage();
  todos.push(newTodo);
  writeToStorage(todos);

  return newTodo;
}

/**
 * @param {string} id
 * @param {TodoUpdates} updates
 * @returns {Todo}
 */
export function updateTodo(id, updates) {
  const cleanId = requireNonEmptyString(id, 'Todo id');

  if (!isObject(updates)) {
    throw new TodoValidationError('Todo updates must be an object.');
  }

  const todos = readFromStorage();
  const index = todos.findIndex((todo) => todo.id === cleanId);

  if (index === -1) {
    throw new TodoStoreError(`Todo not found: ${cleanId}`);
  }

  const current = todos[index];
  /** @type {Todo} */
  const next = { ...current };

  if (Object.prototype.hasOwnProperty.call(updates, 'title')) {
    next.title = requireNonEmptyString(String(updates.title), 'Todo title');
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'completed')) {
    if (typeof updates.completed !== 'boolean') {
      throw new TodoValidationError('Todo completed flag must be a boolean.');
    }
    next.completed = updates.completed;
  }

  next.updatedAt = nowIso();
  todos[index] = normalizeTodo(next);
  writeToStorage(todos);

  return todos[index];
}

/**
 * @param {string} id
 * @returns {Todo}
 */
export function toggleTodoCompletion(id) {
  const todo = getTodoById(id);
  return updateTodo(id, { completed: !todo.completed });
}

/**
 * @param {string} id
 * @returns {boolean}
 */
export function deleteTodo(id) {
  const cleanId = requireNonEmptyString(id, 'Todo id');
  const todos = readFromStorage();
  const nextTodos = todos.filter((todo) => todo.id !== cleanId);

  if (nextTodos.length === todos.length) {
    return false;
  }

  writeToStorage(nextTodos);
  return true;
}

/**
 * @returns {number}
 */
export function clearCompletedTodos() {
  const todos = readFromStorage();
  const nextTodos = todos.filter((todo) => !todo.completed);
  const removedCount = todos.length - nextTodos.length;

  if (removedCount > 0) {
    writeToStorage(nextTodos);
  }

  return removedCount;
}

/**
 * @param {string} id
 * @returns {Todo}
 */
export function getTodoById(id) {
  const cleanId = requireNonEmptyString(id, 'Todo id');
  const todo = readFromStorage().find((item) => item.id === cleanId);

  if (!todo) {
    throw new TodoStoreError(`Todo not found: ${cleanId}`);
  }

  return todo;
}

/**
 * Replaces all todos with validated records.
 * Useful for imports or resets.
 *
 * @param {Todo[]} todos
 * @returns {void}
 */
export function setTodos(todos) {
  if (!Array.isArray(todos)) {
    throw new TodoValidationError('Todos must be an array.');
  }

  writeToStorage(todos);
}