// login.js file used for running the login page. Sends username and password to server
// Also goes back to planner if it worked

const loginForm = document.querySelector('#login-form');
const usernameInput = document.querySelector('#username');
const passwordInput = document.querySelector('#password');
const loginMessage = document.querySelector('#login-message');
const registerButton = document.querySelector('#register-button');

// Send login details to either /api/login or /api/register
async function sendLogin(url) {
    // Let browser check form first
    if (!loginForm.reportValidity()) return;

    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'TravelWingMan' },
        body: JSON.stringify({ username: usernameInput.value, password: passwordInput.value }),
    });
    const data = await response.json();

    if (response.ok) {
        // If works, go back to planner page
        window.location.href = '/'
    } else {
        // Show server's error message and clear password box
        loginMessage.textContent = data.error;
        passwordInput.value = '';
    }
}

// "Log in" = form's submit button
loginForm.addEventListener('submit', event => {
    event.preventDefault(); // stop page from reloading
    sendLogin('/api/login')
});

// "create account" = normal button
registerButton.addEventListener('click', () => sendLogin('/api/register'));