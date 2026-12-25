const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const appSource = fs.readFileSync(__dirname + '/app.js', 'utf8');
const indexSource = fs.readFileSync(__dirname + '/index.html', 'utf8');

// The application must not read from or write to persistent browser storage.
assert.doesNotMatch(appSource, /localStorage\.(getItem|setItem)/);
assert.doesNotMatch(appSource, /sessionStorage\.(getItem|setItem)/);
assert.doesNotMatch(appSource, /indexedDB/);
assert.doesNotMatch(appSource, /createDemoState/);
assert.doesNotMatch(appSource, /Weekly Operations Review/);
assert.match(appSource, /const sessionWorkspaces/);
assert.match(appSource, /function switchWorkspace\(nextMode\)/);
assert.match(indexSource, /data-action="switch-demo"/);
assert.match(indexSource, /data-action="switch-personal"/);
assert.match(indexSource, /data-action="reset-demo"/);

const elements = new Map();
const makeEl = id => ({
  id, innerHTML: '', textContent: '', dataset: {}, value: '', hidden: true,
  disabled: false, lastChild: null,
  classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
  listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn; },
  setAttribute() {}, scrollTo() {}, focus() {}, click() {}, remove() {}
});
[
  'toast', 'main-nav', 'mobile-menu', 'help-button', 'page-content',
  'modal-root', 'sidebar', 'breadcrumb-page', 'breadcrumb-workspace',
  'workspace-name', 'workspace-mode-label', 'workspace-menu',
  'workspace-switch', 'meeting-nav-count', 'action-nav-count', 'import-file'
].forEach(id => elements.set(id, makeEl(id)));

const navItems = [
  'overview', 'meetings', 'decisions', 'commitments',
  'risks', 'dependencies', 'effectiveness'
].map(page => ({ dataset: { page }, classList: { toggle() {} } }));

class FakeElement {
  constructor(action = null, page = null) {
    this.dataset = {};
    if (action) this.dataset.action = action;
    if (page) this.dataset.page = page;
    this.classList = { add() {}, remove() {}, toggle() {} };
  }
  closest(selector) {
    if (selector === '[data-action]' && this.dataset.action) return this;
    if (selector === '[data-page]' && this.dataset.page) return this;
    return null;
  }
}

const listeners = {};
const document = {
  querySelector(selector) {
    if (selector.startsWith('.')) return null;
    return elements.get(selector.replace(/^#/, '')) || null;
  },
  querySelectorAll(selector) {
    return selector === '.nav-item' ? navItems : [];
  },
  addEventListener(name, fn) { (listeners[name] ||= []).push(fn); },
  createElement() { return { click() {}, remove() {}, style: {}, setAttribute() {} }; },
  body: { append() {} },
  listeners
};

const removedKeys = [];
const localStorage = {
  getItem() { throw new Error('Application must not read persistent storage.'); },
  setItem() { throw new Error('Application must not write persistent storage.'); },
  removeItem(key) { removedKeys.push(key); }
};

const sandbox = {
  document,
  window: {
    localStorage,
    scrollTo() {},
    confirm() { return true; },
    print() {}
  },
  Element: FakeElement,
  console, Date, JSON, Math, String, Number, Array, Object, Map, Set,
  Blob: function Blob() {},
  URL: { createObjectURL() { return ''; }, revokeObjectURL() {} },
  setTimeout() { return 1; },
  clearTimeout() {}
};

vm.runInNewContext(appSource, sandbox);

const page = elements.get('page-content');
assert(page.innerHTML.includes('No meetings yet'));
assert(!page.innerHTML.includes('Weekly Operations Review'));
assert(removedKeys.includes('meetbrief-ai-workspace-v2'));
assert(removedKeys.includes('meetbrief-ai-workspace-v3'));
assert(removedKeys.includes('meetbrief-ai-demo-workspace-v1'));

const clickHandler = listeners.click[0];
assert.strictEqual(typeof clickHandler, 'function');

clickHandler({ target: new FakeElement('switch-personal') });
assert.strictEqual(elements.get('workspace-name').textContent, 'My workspace');
assert(page.innerHTML.includes('No meetings yet'));

clickHandler({ target: new FakeElement('switch-demo') });
assert.strictEqual(elements.get('workspace-name').textContent, 'Demo workspace');
assert(page.innerHTML.includes('No meetings yet'));

for (const route of [
  'overview', 'meetings', 'decisions', 'commitments',
  'risks', 'dependencies', 'effectiveness', 'new-meeting'
]) {
  clickHandler({ target: new FakeElement(null, route) });
  assert(page.innerHTML.length > 100, 'Page did not render: ' + route);
  assert(elements.get('breadcrumb-page').textContent.length > 0);
  if (route === 'decisions') {
    assert(page.innerHTML.includes('＋ Record decision'), 'Decision Ledger Record decision button is missing.');
    assert(page.innerHTML.includes('data-action=\"add-decision\"'), 'Decision Ledger button action is missing.');
  }
}

console.log('MeetBrief session-only tests passed: no storage reads/writes, legacy keys removed, both workspaces empty, and all 8 views render.');
