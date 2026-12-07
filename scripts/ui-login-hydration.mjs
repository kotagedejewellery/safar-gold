// Until Svelte hydrates, the login form posts natively to the auth endpoint and the browser
// shows its JSON instead of the app, so a test that submits too early never reaches its page.
// The password reveal toggle only works after hydration, which makes it a reliable signal.
export function waitForLoginHydration(run) {
	for (let attempt = 0; attempt < 60; attempt++) {
		run('eval', 'document.querySelector(".password-toggle")?.click()');
		if (run('eval', 'document.querySelector("#password")?.type').includes('text')) {
			run('eval', 'document.querySelector(".password-toggle").click()');
			if (!run('eval', 'document.querySelector("#password").type === "password"').includes('true')) throw new Error('Password toggle did not restore after the hydration check');
			return;
		}
		run('wait', '500');
	}
	throw new Error('Login page did not hydrate within 30 seconds');
}
