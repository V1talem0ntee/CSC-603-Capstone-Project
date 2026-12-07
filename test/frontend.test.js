const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('planner starts when optional traveler and model controls are absent', async () => {
  const publicDir = path.join(__dirname, '..', 'public');
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  const elements = new Map(ids.map(id => [id, {
    addEventListener() {},
    classList: { add() {}, remove() {} },
    disabled: false,
    hidden: false,
    setAttribute() {},
    setCustomValidity() {},
    textContent: '',
    value: '',
  }]));
  elements.get('connect-button').disabled = true;

  const context = {
    AbortSignal,
    console,
    document: {
      body: { dataset: {} },
      querySelector(selector) { return elements.get(selector.slice(1)) || null; },
    },
    fetch: async url => {
      assert.equal(url, '/api/auth/status');
      return { ok: true, json: async () => ({ connected: false, planEnabled: false }) };
    },
    itineraryView: { getTrip: () => null, hasPlan: () => false },
    Personalization: {},
    setTimeout,
    clearTimeout,
    TravelPlan: { traveler: { name: 'Test traveler', origin: 'Test origin' } },
    URL,
    window: { addEventListener() {}, location: { assign() {} } },
  };

  vm.runInNewContext(fs.readFileSync(path.join(publicDir, 'app.js'), 'utf8'), context);
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(elements.get('connect-button').disabled, false);
  assert.equal(elements.get('account-status').textContent, 'Not connected. You can try the form in demo mode.');
});
