const message = document.getElementById("message");
const language = document.getElementById("language");
const tone = document.getElementById("tone");
const analyzeBtn = document.getElementById("analyzeBtn");
const exampleBtn = document.getElementById("exampleBtn");
const charCount = document.getElementById("charCount");
const loading = document.getElementById("loading");
const results = document.getElementById("results");
const errorBox = document.getElementById("errorBox");
const copyBtn = document.getElementById("copyBtn");

let loadingTimer;

// Live character counter

function updateCounter() {
    charCount.textContent = `${message.value.length} / 5000`;
}

message.addEventListener("input", updateCounter);

// Interactive example messages

const examples = [
    "Attend the meeting tomorrow. Bring the required documents and complete the payment beforehand.",

    "Your delivery has been rescheduled. Please be available at the specified location.",

    "Complete the assignment before the deadline and submit it in the required format.",

    "Your booking is confirmed. Arrive early and bring the necessary identification."
];

let exampleIndex = 0;

exampleBtn.addEventListener("click", () => {
    message.value = examples[exampleIndex];
    exampleIndex = (exampleIndex + 1) % examples.length;
    updateCounter();
    message.focus();
});

// Display error messages

function showError(text) {
    errorBox.textContent = text;
    errorBox.hidden = false;
}

// Animated loading messages

function startLoading() {
    const stages = [
        "Understanding your message...",
        "Looking for missing details...",
        "Detecting ambiguities...",
        "Preparing your clarity report..."
    ];

    let index = 0;
    const loadingText = loading.querySelector("p");

    loadingText.textContent = stages[index];

    loadingTimer = setInterval(() => {
        index = (index + 1) % stages.length;
        loadingText.textContent = stages[index];
    }, 1800);
}

// Display analysis lists safely

function renderList(id, items) {
    const list = document.getElementById(id);
    list.replaceChildren();

    if (!Array.isArray(items) || items.length === 0) {
        const li = document.createElement("li");
        li.textContent = "None identified.";
        list.appendChild(li);
        return;
    }

    items.forEach(item => {
        const li = document.createElement("li");
        li.textContent = String(item);
        list.appendChild(li);
    });
}

// Main AI analysis

async function analyzeMessage() {

    const text = message.value.trim();

    errorBox.hidden = true;

    if (!text) {
        showError("Please enter a message to analyze.");
        message.focus();
        return;
    }

    if (!tone) {
        showError("The reply tone control is unavailable. Refresh the page and try again.");
        return;
    }

    analyzeBtn.disabled = true;
    analyzeBtn.textContent = "✦ Analyzing...";
    results.hidden = true;
    loading.hidden = false;

    startLoading();

    try {
        const response = await fetch("/analyze", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: text,
                language: language.value,
                tone: tone.value
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Analysis failed.");
        }

        document.getElementById("summary").textContent =
            data.summary || "No summary available.";

        renderList("missingList", data.missing_information);
        renderList("ambiguityList", data.ambiguities);
        renderList("contradictionList", data.contradictions);
        renderList("questionsList", data.questions);

        document.getElementById("suggestedReply").textContent =
            data.suggested_reply || "No clarification required.";

        results.hidden = false;
        renderClarity(data);
renderPriorities(data.priorities);

        results.scrollIntoView({
            behavior: window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            ).matches ? "auto" : "smooth",
            block: "start"
        });

    } catch (error) {
        showError(error.message || "Something went wrong.");

    } finally {
        clearInterval(loadingTimer);
        loading.hidden = true;
        analyzeBtn.disabled = false;
        analyzeBtn.textContent = "✦ Analyze message";
    }
}

analyzeBtn.addEventListener("click", analyzeMessage);

// Keyboard shortcut: Command + Enter

message.addEventListener("keydown", event => {
    if ((event.metaKey || event.ctrlKey) &&
        event.key === "Enter" &&
        !analyzeBtn.disabled) {

        event.preventDefault();
        analyzeMessage();
    }
});

// Copy clarification message

copyBtn.addEventListener("click", async () => {

    const reply = document.getElementById("suggestedReply").textContent;

    try {
        await navigator.clipboard.writeText(reply);

        copyBtn.textContent = "✓ Copied!";

        setTimeout(() => {
            copyBtn.textContent = "Copy message";
        }, 2000);

    } catch {
        showError("Unable to copy. Please copy the message manually.");
    }
});

updateCounter();
// Animated clarity score

let scoreFrame;

function renderClarity(data) {

    cancelAnimationFrame(scoreFrame);

    const score = Math.max(
        0, Math.min(100, Number(data.clarity_score) || 0)
    );

    const ring = document.getElementById("scoreRing");
    const value = document.getElementById("scoreValue");
    const label = document.getElementById("scoreLabel");

    let color;
    let status;

    if (score >= 90) {
        color = "#34d399";
        status = "Clear and complete";
    } else if (score >= 70) {
        color = "#60a5fa";
        status = "Mostly clear";
    } else if (score >= 40) {
        color = "#fbbf24";
        status = "Important details missing";
    } else {
        color = "#f87171";
        status = "Highly incomplete";
    }

    ring.style.setProperty("--score-color", color);

    label.textContent = status;

    document.getElementById("scoreReason").textContent =
        data.score_reason || "";

    const start = performance.now();
    const duration = 1000;

    function animate(now) {
        const progress = Math.min(
            (now - start) / duration, 1
        );

        const current = Math.round(score * progress);

        value.textContent = current;
        ring.style.setProperty("--score", `${current}%`);

        if (progress < 1) {
            scoreFrame = requestAnimationFrame(animate);
        }
    }

    if (window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches) {
        value.textContent = score;
        ring.style.setProperty("--score", `${score}%`);
    } else {
        scoreFrame = requestAnimationFrame(animate);
    }
}

// Priority breakdown

function renderPriorities(items) {

    const container = document.getElementById("priorityList");

    container.replaceChildren();

    if (!Array.isArray(items) || items.length === 0) {
        container.textContent = "No priorities identified.";
        return;
    }

    items.forEach(item => {

        if (!item || typeof item.detail !== "string") {
            return;
        }

        const row = document.createElement("div");
        row.className = "priority-item";

        const badge = document.createElement("span");

        const priority = ["Critical", "Important", "Optional"]
            .includes(item.priority)
            ? item.priority : "Important";

        badge.className =
            `priority-badge priority-${priority.toLowerCase()}`;

        badge.textContent = priority;

        const detail = document.createElement("span");

        detail.className = "priority-detail";
        detail.textContent = item.detail;

        row.append(badge, detail);
        container.appendChild(row);
    });
}