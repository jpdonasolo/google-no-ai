// Google's search field is a textarea on the results page and an input on some layouts.
const SEL = 'textarea[name="q"], input[name="q"]';
// Room left of the clear/mic/lens icons so the query text does not run under the chip.
const TEXT_RESERVE = 42;

let enabled = true;
let queued = false;

// Same token the background script appends. Only a standalone -ai counts.
function withoutAi(q) {
    return q.replace(/(^|\s+)-ai(?=\s+|$)/g, " ").replace(/\s+/g, " ").trim();
}

// Chip drawn inside the search bar. Green means the -ai filter is on, red means it is off.
const badge = document.createElement("div");
badge.textContent = "AI";
Object.assign(badge.style, {
    position: "absolute",
    top: "50%",
    transform: "translateY(-50%)",
    font: "700 12px sans-serif",
    lineHeight: "16px",
    padding: "2px 6px",
    border: "1.5px solid",
    borderRadius: "6px",
    cursor: "pointer",
    userSelect: "none",
    zIndex: "10",
    background: "transparent"
});

// Color and tooltip follow the stored on/off state.
function paint() {
    const color = enabled ? "#2e7d32" : "#d32f2f";
    badge.style.color = color;
    badge.style.borderColor = color;
    badge.title = enabled ? "AI filter on. Click to turn off." : "AI filter off. Click to turn on.";
}

// The rounded search bar is an ancestor of the input. Match it by its pill radius.
function findPill(input) {
    for (let el = input.parentElement; el && el !== document.body; el = el.parentElement) {
        const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius);
        if (radius >= 20 && el.offsetWidth > input.offsetWidth) return el;
    }
    return input.parentElement;
}

// Sit the chip just to the left of the icons, which start where the field ends.
function place(pill, input) {
    const pillRect = pill.getBoundingClientRect();
    const inputRect = input.getBoundingClientRect();
    badge.style.right = `${Math.round(pillRect.right - inputRect.right + 6)}px`;
}

// Attach the chip to the current search bar. Google replaces that bar, so this can run again.
function mount() {
    const input = document.querySelector(SEL);
    if (!input) return;
    const pill = findPill(input);
    if (!pill) return;
    if (getComputedStyle(pill).position === "static") pill.style.position = "relative";
    input.style.boxSizing = "border-box";
    input.style.paddingRight = `${TEXT_RESERVE}px`;
    if (badge.parentElement !== pill) pill.appendChild(badge);
    place(pill, input);
}

// Storage is the shared switch. The background script applies it to searches and the toolbar badge.
badge.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    browser.storage.local.set({ enabled: !enabled });
});

// Drop a standalone -ai from the open search and reload once. A query without one is left alone.
function stripAiFromQuery() {
    const url = new URL(location.href);
    const q = url.searchParams.get("q");
    if (q == null) return;
    const next = withoutAi(q);
    if (next === q) return;
    url.searchParams.set("q", next);
    location.replace(url.toString());
}

// The request already ran with -ai. Hide that token in the box and the address bar.
function cleanDisplay() {
    if (!enabled) return;

    const input = document.querySelector(SEL);
    if (input && document.activeElement !== input) {
        const cleaned = withoutAi(input.value);
        if (cleaned !== input.value) input.value = cleaned;
    }

    const url = new URL(location.href);
    const q = url.searchParams.get("q");
    if (q != null) {
        const next = withoutAi(q);
        if (next !== q) {
            url.searchParams.set("q", next);
            history.replaceState(history.state, "", url);
        }
    }
}

browser.storage.local.get({ enabled: true }).then((result) => {
    enabled = result.enabled !== false;
    paint();
    if (!enabled) stripAiFromQuery();
    else cleanDisplay();
});

// Keep the chip in sync when the toolbar button or the shortcut flips the switch.
// Reload so the open search runs again with or without the filter.
browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.enabled) return;
    enabled = changes.enabled.newValue;
    paint();
    location.reload();
});

// Google rebuilds the search bar as the page loads. Fold those bursts into one frame.
function scheduleMount() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
        queued = false;
        mount();
        cleanDisplay();
    });
}

scheduleMount();
new MutationObserver(scheduleMount).observe(document.documentElement, { childList: true, subtree: true });
window.addEventListener("resize", scheduleMount);
