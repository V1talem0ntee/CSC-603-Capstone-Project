// file to route all server routes for login and saved drafts

const crypto = require('node:crypto');
const { createAccounts } = require('./account');
const {restorePlan } = require('./public/itinerary');

// Where users and drafts are saved
let accounts = createAccounts();

// Keeps track of who is logged in
const loggedInUsers = new Map();

// Tests call this so they can use a temp folder instead of .local
function useAccounts(testAccounts) {
    accounts = testAccounts;
}

// HELPERS

// Send JSON reply
function send(res, status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
    return true;
}

// Get one cookie's value from the request
function readCookie(req,name) {
    const cookies = (req.headers.cookie || '').split(';').map(cookie => cookie.trim());
    const found = cookies.find(cookie => cookie.startsWith(name + '='));
    return found ? found.slice(name.length + 1) : undefined;
}

// Read the JSON the browser sent
function readBody(req) {
    return new Promise((resolve, reject) => {
        let text = '';
        req.on('data', chunk => {
            text += chunk;
            if (text.length > 512 * 1024) {
                reject(Object.assign(new Error('Too much data to save'), { status: 413 }));
            }
        });
        req.on('end', () => {
            try {
                resolve(JSON.parse(text || '{}'));
            } catch (err) {
                reject(Object.assign(new Error('Invalid JSON'), { status: 400 }));
            }
        });
        req.on('error', reject);
    });
}

// ROUTES

// Returns true if request was a login/drafts or false if server.js carries its own routes
async function handleAccountRoutes(req, res, pathname) {
    const loginToken = readCookie(req, 'wingman_user');
    const username = loggedInUsers.get(loginToken);

    try {
        // GET /api/account - Tells page who is logged in
        if (req.method === 'GET' && pathname === '/api/account') {
            return send(res, 200, { loggedIn: Boolean(username), username: username || null });
            }

        // POST /api/register - Check details and allow user to register
        if (req.method === 'POST' && (pathname === '/api/register' || pathname === '/api/login')) {
            const body = await readBody(req);
            const name = pathname === '/api/register' ? accounts.register(body.username, body.password) : accounts.login(body.username, body.password);
            const token = crypto.randomBytes(32).toString('hex');
            loggedInUsers.set(token, name);
            res.setHeader('Set-Cookie', `wingman_user=${token}; HttpOnly; SameSite=Lax; Path=/`);
            return send(res, 200, { loggedIn: true, username: name });
        }

        // POST /api/logout - Log the user out by forgetting their session and clearing the cookie
        if (req.method === 'POST' && pathname === '/api/logout') {
            loggedInUsers.delete(loginToken);
            res.setHeader('Set-Cookie', 'wingman_user=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
            return send(res, 200, { loggedIn: false });
        }

        // Need to be logged in to save drafts
        if (pathname.startsWith('/api/drafts') && !username) {
            return send(res, 401, { error: 'Need to log in to save drafts' });
        }

        // GET /api/drafts - Send back user's drafts
        if (req.method === 'GET' && pathname === '/api/drafts') {
            return send(res, 200, { drafts: accounts.listDrafts(username) });
        }

        // POST /api/drafts - Save a new draft
        if (req.method === 'POST' && pathname === '/api/drafts') {
            const body = await readBody(req);
            const name = typeof body.name === 'string' ? body.name.trim().slice(0,80) : '';
            if (!name) {
                return send(res, 400, { error: 'Please give your draft a name' });
            }

            // Only keep the five trip form fields, saved as plain text
            const form = {};
            for (const key of ['destination', 'startDate', 'endDate', 'budget', 'transportMode']) {
                form[key] = String(body.form?.[key] ?? '').slice(0, 120);
            }

            // Check the itinerary with the restorePlan function to make sure it is valid
            const plan = body.plan ? restorePlan(body.plan) : null;
            if (body.plan && !plan) {
                return send(res, 400, { error: 'Invalid itinerary, it will not be saved' });
            }

            const draft = accounts.saveDraft(username, name, form, plan);
            return send(res, 200, { draft });
        }

        // POST /api/drafts/:id/delete - Delete a draft
        if (req.method === 'POST' && pathname === '/api/drafts/delete') {
            const body = await readBody(req);
            accounts.deleteDraft(username, body.id);
            return send(res, 200, { deleted: true });
        }
    } catch (err) {
        return send(res, err.status || 500, { error: err.status ? err.message : 'Something went wrong.' });
    }

    return false;
}

module.exports = { handleAccountRoutes, useAccounts };