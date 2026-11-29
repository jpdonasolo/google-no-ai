// Remove -ai from the query
function withoutAi(q) {
    return q.replace(/(^|\s+)-ai(?=\s+|$)/g, " ").replace(/\s+/g, " ").trim();
}

// Add -ai to the query
function withAi(q) {
    const stripped = withoutAi(q);
    return stripped ? `${stripped} -ai` : "-ai";
}

const searchUrls = browser.runtime.getManifest().content_scripts[0].matches;

let enabled = true;

const ready = browser.storage.local.get({ enabled: true })
    .then((r) => { enabled = r.enabled !== false; })
    .catch(() => { })
    .finally(render);


// Render the badge
function render() {
    browser.action.setBadgeText({ text: enabled ? "ON" : "OFF" });
    browser.action.setBadgeBackgroundColor({ color: enabled ? "#2e7d32" : "#757575" });
}

// Toggle the extension
async function toggle() {
    enabled = !enabled;
    await browser.storage.local.set({ enabled });
    render();
}

browser.action.onClicked.addListener(toggle);
browser.commands.onCommand.addListener((command) => {
    if (command === "toggle") toggle();
});
browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.enabled) return;
    enabled = changes.enabled.newValue;
    render();
});

browser.webRequest.onBeforeRequest.addListener(
    async (details) => {
        await ready;

        const url = new URL(details.url);
        const q = url.searchParams.get("q");
        if (q == null) return {};

        // Off: drop any -ai. On: keep a trailing +ai as a one-off, otherwise force one -ai.
        const next = !enabled
            ? withoutAi(q)
            : /(^|\s)\+ai$/.test(q.trim()) ? withoutAi(q) : withAi(q);

        if (next === q) return {};
        url.searchParams.set("q", next);
        return { redirectUrl: url.toString() };
    },
    {
        urls: searchUrls,
        types: ["main_frame"]
    },
    ["blocking"]
);
