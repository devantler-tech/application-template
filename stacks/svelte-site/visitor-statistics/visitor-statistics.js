(() => {
	const script = document.querySelector('script[data-visitor-statistics]');
	const settings = document.querySelector('[data-statistics-settings]');
	const panel = document.querySelector('[data-statistics-panel]');
	const heading = panel?.querySelector('#statistics-title');
	const allow = panel?.querySelector('[data-statistics-allow]');
	const deny = panel?.querySelector('[data-statistics-deny]');
	const { origin, websiteId } = script?.dataset ?? {};
	if (!origin || !websiteId || !settings || !heading || !allow || !deny) return;

	const endpoint = new URL('/api/send', origin);
	const storageKey = `visitor-statistics:${endpoint.origin}:${websiteId.toLowerCase()}`;
	let storage;
	try {
		storage = window.localStorage;
	} catch {
		// The current page can still honor an explicit choice.
	}

	function readChoice() {
		try {
			return storage?.getItem(storageKey);
		} catch {
			return undefined;
		}
	}

	let storedChoice = readChoice();
	let attempted = false;

	function sendView() {
		if (attempted) return;
		attempted = true;
		void fetch(endpoint, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			redirect: 'error',
			body: JSON.stringify({
				type: 'event',
				payload: {
					website: websiteId,
					hostname: location.hostname,
					url: location.pathname,
					language: document.documentElement.lang
				}
			})
		}).catch(() => undefined);
	}

	function showPanel(open) {
		panel.hidden = !open;
		settings.setAttribute('aria-expanded', String(open));
	}

	function closePanel() {
		showPanel(false);
		settings.focus();
	}

	function choose(choice) {
		storedChoice = choice;
		try {
			// Remove an earlier grant even if saving the new choice exceeds storage quota.
			if (choice === 'deny') storage?.removeItem(storageKey);
			storage?.setItem(storageKey, choice);
		} catch {
			// A choice still applies on this page when it cannot be saved.
		}
		closePanel();
		if (choice === 'allow') sendView();
	}

	heading.tabIndex = -1;
	if (panel.id) settings.setAttribute('aria-controls', panel.id);
	showPanel(storedChoice !== 'allow' && storedChoice !== 'deny');
	settings.hidden = false;
	settings.addEventListener('click', () => {
		if (!panel.hidden) {
			closePanel();
			return;
		}
		showPanel(true);
		heading.focus();
	});
	panel.addEventListener('keydown', (event) => {
		if (event.key === 'Escape') closePanel();
	});
	allow.addEventListener('click', () => choose('allow'));
	deny.addEventListener('click', () => choose('deny'));
	window.addEventListener('storage', (event) => {
		if (event.storageArea === storage && (event.key === storageKey || event.key === null)) {
			storedChoice = readChoice();
		}
	});
	window.addEventListener('pageshow', () => {
		// Read again in case a revocation was made while this page was loading or cached.
		if (storedChoice === 'allow' && readChoice() === 'allow') sendView();
	});
})();
