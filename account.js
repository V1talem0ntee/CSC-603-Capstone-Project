// js file used for handling user accounts and saved drafts

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// Files go in dataDir while tests pass into a temp folder
function createAccounts(dataDir = path.join(__dirname, '.local')) {
    const usersFile = path.join(dataDir, 'users.json');
    const draftsFolder = path.join(dataDir, 'drafts');

    // HELPERS

    // Read JSON file. If file does not exist, return defaultValue
    function readJsonFile(file, defaultValue) {
        if (!fs.existsSync(file)) {
            return defaultValue;
        }
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    }

    // Save data to JSON file
    // Also create folder if it doesn't exist
    function writeJsonFile(file, data) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(data, null, 2));
    }

    // Make an error that carries HTTP status code
    function httpError(message, status) {
        const error = new Error(message);
        error.status = status;
        return error;
    }

    // Turn password in hash using scrypt
    function hashPassword(password, salt) {
        return crypto.scryptSync(password, salt, 64).toString('hex');
    }

    // Usernames only use letters, numbers, and underscores
    function isValidUsername(username) {
        return typeof username === 'string' && /^[a-zA-Z0-9_]{3,20}$/.test(username);
    }

    // ACCOUNTS

    // Create a new account, return Username (in lowercase)
    function register(username, password) {
        if (!isValidUsername(username)) {
            throw httpError('Invalid username. Username must be 3-20 letters, numbers, or underscores', 400);
        }
        if (typeof password !== 'string' || password.length < 8) {
            throw httpError('Password must be at least 8 characters long', 400);
        }
        username = username.toLowerCase();

        const users = readJsonFile(usersFile, {});
        if (Object.hasOwn(users, username)) {
            throw httpError('Username is already taken', 409);
        }

        // Only save salt and hash, no the password
        const salt = crypto.randomBytes(16).toString('hex');
        users[username] = {
            salt: salt,
            hash: hashPassword(password, salt),
        };
        writeJsonFile(usersFile, users);
        return username;
    }

    // Check a username and password, returns username if correct
    function login(username, password) {
        const users = readJsonFile(usersFile, {});
        const name = isValidUsername(username) ? username.toLowerCase() : '';
        const user = Object.hasOwn(users, name) ? users[name] : null;

        // hash the password with the stored salt and compare to stored hash
        // give same message for a wrong username or a wrong password
        if (!user || typeof password !== 'string' || hashPassword(password, user.salt) !== user.hash) {
            throw httpError('Invalid username or password', 401);
        }
        return name;
    }

    // DRAFTS

    // Each user's drafts live in their own file
    function draftsFileFor(username) {
        return path.join(draftsFolder, username + '.json');
    }

    // Get all drafts for a user
    function listDrafts(username) {
        return readJsonFile(draftsFileFor(username), []);
    }

    // Add a new draft to the front of the user's list
    function saveDraft(username, name, form, plan) {
        const drafts = listDrafts(username);
        const draft = {
            id: crypto.randomUUID(),
            name: name,
            savedAt: new Date().toISOString(),
            form: form,
            plan: plan,
        };
        drafts.unshift(draft);
        writeJsonFile(draftsFileFor(username), drafts);
        return draft;
    }

    // Remove draft by id
    function deleteDraft(username, id) {
        const remaining = listDrafts(username).filter(draft => draft.id !== id);
        writeJsonFile(draftsFileFor(username), remaining);
    }

    return {
        register,
        login,
        listDrafts,
        saveDraft,
        deleteDraft,
    };
}

module.exports = { createAccounts };