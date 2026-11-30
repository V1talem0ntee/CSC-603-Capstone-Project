// Tests for login and saved drafts. Run with: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PassThrough } = require('node:stream');
const Plan = require('../public/itinerary');
const { createApp } = require('../server')
const { createAccounts } = require('../account');
const { useAccounts } = require('../accountRoutes');

// Starts test copy of the app that saves into a temp folder
function startTestApp() {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wingman-test-'));
    useAccounts(createAccounts(folder));
    const app = createApp({ hostId : 'urn:uuid:test' });
    let cookie = '';

    async function call(method, url, body) {
        // fake request with the headers the server expects
        const req = new PassThrough();
        req.method = method;
        req.url = url;
        req.headers = { host: '127.0.0.1:3000', 'x-requested-with': 'TravelWingMan', cookie: cookie };

        // A fake response that records what the server sends back
        const res = {
            setHeader(name, value) {
                if (name === 'Set-Cookie' && value.startsWith('wingman_user=')) cookie = value.split(';')[0];
            },
            writeHead(status) {
                this.status = status;
            },
            end(text) {
                this.body = JSON.parse(text);
            },
        };

        const done = app(req, res);
        req.end(body ? JSON.stringify(body) : undefined);
        await done;
        return res;
    }

    return { call, folder };
}

test('can register, log out, and log back in', async () => {
    const { call, folder } = startTestApp();

    const registered = await call('POST', '/api/register', { username: 'Wifi', password: 'travel1234' });
    assert.equal(registered.status, 200);
    assert.equal((await call('GET', '/api/account')).body.username, 'wifi');

    // Real password should not be anywhere in the saved file.
    const usersFile = fs.readFileSync(path.join(folder, 'users.json'), 'utf8');
    assert.equal(usersFile.includes('travel1234'), false);

    // Same username can't be used twice.
    assert.equal((await call('POST', '/api/register', { username: 'wifi', password: 'other12345' })).status, 409);

    await call('POST', '/api/logout');
    assert.equal((await call('GET', '/api/account')).body.loggedIn, false);

    // Wrong password fails, right password works.
    assert.equal((await call('POST', '/api/login', { username: 'wifi', password: 'wrongpass' })).status, 401);
    assert.equal((await call('POST', '/api/login', { username: 'wifi', password: 'travel1234' })).status, 200);
});

test('bad usernames and short passwords are rejected', async () => {
    const { call } = startTestApp();
    assert.equal((await call('POST', '/api/register', { username: '../hack', password: 'travel1234' })).status, 400);
    assert.equal((await call('POST', '/api/register', { username: 'okname', password: 'short' })).status, 400);
});

test('drafts need a login and each user only sees their own', async () => {
    const { call } = startTestApp();
    const form = { destination: 'San Francisco', startDate: '2027-03-13', endDate: '2027-03-15', budget: '900', transportMode: 'walking' };

    // Not logged in -> 401
    assert.equal((await call('GET', '/api/drafts')).status, 401);

    // Log in and save one draft with an itinerary and one without.
    await call('POST', '/api/register', { username: 'wifi', password: 'travel1234' });
    const plan = { ...Plan.demoPlan(form), mode: 'demo' };
    assert.equal((await call('POST', '/api/drafts', { name: 'SF trip', form, plan })).status, 200);
    assert.equal((await call('POST', '/api/drafts', { name: 'Just the form', form })).status, 200);

    // Draft with no name or a broken itinerary is rejected.
    assert.equal((await call('POST', '/api/drafts', { name: '', form })).status, 400);
    assert.equal((await call('POST', '/api/drafts', { name: 'Bad', form, plan: { broken: true } })).status, 400);

    const drafts = (await call('GET', '/api/drafts')).body.drafts;
    assert.equal(drafts.length, 2);
    assert.equal(drafts[0].name, 'Just the form'); // newest first
    assert.equal(drafts[0].plan, null);
    assert.ok(Plan.restorePlan(drafts[1].plan)); // saved itinerary still works

    // Different user sees none of wifi's drafts.
    await call('POST', '/api/logout');
    await call('POST', '/api/register', { username: 'teammate', password: 'travel1234' });
    assert.equal((await call('GET', '/api/drafts')).body.drafts.length, 0);

    // Back as wifi, delete one draft.
    await call('POST', '/api/login', { username: 'wifi', password: 'travel1234' });
    await call('POST', '/api/drafts/delete', { id: drafts[0].id });
    assert.equal((await call('GET', '/api/drafts')).body.drafts.length, 1);
});