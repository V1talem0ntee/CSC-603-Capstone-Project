// drafts.js file which runs on the planner page and handles the "My saved drafts" box.
// shows who is logged in, saves drafts, and load or deltes them

// Parts of the drafts box which need changing
const accountName = document.querySelector('#account-name');
const loginLink = document.querySelector('#login-link');
const logoutButton = document.querySelector('#logout-button');
const draftForm = document.querySelector('#draft-form');
const draftName = document.querySelector('#draft-name');
const draftMessage = document.querySelector('#draft-message');
const draftList = document.querySelector('#draft-list');

// Trip form inputs that get saved in draft
const tripFields = {
    destination: document.querySelector('#destination'),
    startDate: document.querySelector('#start-date'),
    endDate: document.querySelector('#end-date'),
    budget: document.querySelector('#budget'),
    transportMode: document.querySelector('#transport-mode'),
};

// Sned POST request to server and return the JSON reply
// Throws error if something goes wrong
async function postToServer(url, data) {
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'TravelWingMan' },
        body: JSON.stringify(data || {}),
    });
    const reply = await response.json();
    if (!response.ok) throw new Error(reply.error);
    return reply;
}

// Get this user's drafts from the server and show them in the list
async function showDrafts() {
    const response = await fetch('/api/drafts');
    const reply = await response.json();
    draftList.replaceChildren(); // clear old list

    if (reply.drafts.length === 0) {
        draftList.textContent = 'No saved drafts yet.';
        return;
    }

    // Make row for each draft, with Load and Delete buttons
    for (const draft of reply.drafts) {
        const row = document.createElement('li');
        row.className = 'draft-item';

        // textContent so draft name never runs as code
        const label = document.createElement('span');
        const savedTime = new Date(draft.savedAt).toLocaleString();
        label.textContent = `${draft.name} (${draft.form.destination || 'no destination'}) - saved ${savedTime}`;

        const loadButton = document.createElement('button');
        loadButton.type = 'button';
        loadButton.className = 'text-button';
        loadButton.textContent = 'Load';
        loadButton.addEventListener('click', () => loadDraft(draft));

        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.className = 'text-button delete-button';
        deleteButton.textContent = 'Delete';
        deleteButton.addEventListener('click', () => deleteDraft(draft));

        row.append(label, loadButton, deleteButton);
        draftList.append(row);
    }
}

// Put draft's saved values back into the trip form, and reopen itinerary
function loadDraft(draft) {
    for (const key in tripFields) {
        tripFields[key].value = draft.form[key];
    }
    // display plan from intineraryView
    if (draft.plan) itineraryView.show(draft.plan);
    draftMessage.textContent = `Loaded "${draft.name}".`;
}

// Delete a draft, then refresh list
async function deleteDraft(draft) {
    await postToServer('/api/drafts/delete', { id: draft.id });
    draftMessage.textContent = `Deleted "${draft.name}".`;
    showDrafts();
}

// "Save draft" button - collects form values and current itnerary, then saves them
draftForm.addEventListener('submit', async event => {
    event.preventDefault(); // stop the page from reloading

    const form = {};
    for (const key in tripFields) {
        form[key] = tripFields[key].value;
    }

    try {
        await postToServer('/api/drafts', {
            name: draftName.value,
            form: form,
            plan: itineraryView.getPlan(), // null if there's no itinerary plan
        });
        draftMessage.textContent = `Saved "${draftName.value}".`;
        showDrafts();
    } catch (error) {
        draftMessage.textContent = error.message;
    }
});

// "Log out" button - tell server, then reload the page so it shows logged out
logoutButton.addEventListener('click', async () => {
    await postToServer('/api/logout');
    window.location.reload();
});

// When the page opens, ask server who is logged in
async function checkLogin() {
    const response = await fetch('/api/account');
    const account = await response.json();

    if (account.loggedIn) {
        accountName.textContent = `Logged in as ${account.username}`;
        logoutButton.hidden = false;
        draftForm.hidden = false;
        showDrafts();
    } else {
        accountName.textContent = 'You are not logged in.';
        loginLink.hidden = false;
    }
}

checkLogin();