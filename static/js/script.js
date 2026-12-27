const message = document.getElementById("message");
const language = document.getElementById("language");
const tone = document.getElementById("tone");
const analyzeBtn = document.getElementById("analyzeBtn");
const exampleBtn = document.getElementById("exampleBtn");
const charCount = document.getElementById("charCount");
const loading = document.getElementById("loading");
const loadingText = loading.querySelector("p");
const results = document.getElementById("results");
const errorBox = document.getElementById("errorBox");
const copyBtn = document.getElementById("copyBtn");
const repairFields = document.getElementById("repairFields");
const repairProgressLabel = document.getElementById("repairProgressLabel");
const repairProgressTrack = document.getElementById("repairProgressTrack");
const repairProgressBar = document.getElementById("repairProgressBar");
const repairFormError = document.getElementById("repairFormError");
const buildRepairBtn = document.getElementById("buildRepairBtn");
const repairOutcome = document.getElementById("repairOutcome");
const repairBefore = document.getElementById("repairBefore");
const repairAfter = document.getElementById("repairAfter");
const repairReassessmentStatus =
    document.getElementById("repairReassessmentStatus");
const copyRepairedBtn = document.getElementById("copyRepairedBtn");
const whatIfDetail = document.getElementById("whatIfDetail");
const runWhatIfBtn = document.getElementById("runWhatIfBtn");
const whatIfError = document.getElementById("whatIfError");
const whatIfResult = document.getElementById("whatIfResult");
const resolveConversationBtn =
    document.getElementById("resolveConversationBtn");
const resolverFollowups = document.getElementById("resolverFollowups");
const resolverError = document.getElementById("resolverError");
const resolverResult = document.getElementById("resolverResult");

let repairInputs = [];
let exampleIndex = 0;
let scoreFrame = null;
let originalMessage = "";
let repairedMessage = "";
let latestAnalysis = null;
let latestConfirmedInformation = [];

function notifyContextMateAnalysis() {
    if (!latestAnalysis) {
        return;
    }

    window.dispatchEvent(new CustomEvent("contextgap:analysis-updated", {
        detail: {
            context: {
                original_message: originalMessage,
                summary: latestAnalysis.summary,
                clarity_score: Math.round(latestAnalysis.clarity_score),
                missing_information: latestAnalysis.missing_information,
                ambiguities: latestAnalysis.ambiguities,
                contradictions: latestAnalysis.contradictions,
                priorities: latestAnalysis.priorities,
                suggested_reply: latestAnalysis.suggested_reply,
                confirmed_information: latestConfirmedInformation
            }
        }
    }));
}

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

async function postJson(url, payload) {
    let response;

    try {
        response = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(payload)
        });
    } catch {
        throw new Error("Unable to reach ContextGap AI. Check your connection and try again.");
    }

    let data;
    try {
        data = await response.json();
    } catch {
        throw new Error("The server returned an unreadable response. Please try again.");
    }

    if (!response.ok) {
        throw new Error(data?.error || `Request failed (${response.status}).`);
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("The server returned an invalid response. Please try again.");
    }

    return data;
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

function renderAnalysis(data, assessedMessage = originalMessage) {
    document.getElementById("summary").textContent =
        data.summary || "No summary available.";

    renderList("missingList", data.missing_information);
    renderList("ambiguityList", data.ambiguities);
    renderList("contradictionList", data.contradictions);
    renderList("questionsList", data.questions);

    document.getElementById("suggestedReply").textContent =
        data.suggested_reply || "No clarification required.";

    const assumptions = data.assumption_analysis || {};
    renderList("explicitFactsList", assumptions.explicit_facts);
    renderList("interpretationsList", assumptions.reasonable_interpretations);
    renderList("assumptionsList", assumptions.unsupported_assumptions);
    renderList("confirmationList", assumptions.needs_confirmation);

    const readinessLabels = {
        ready: "Ready to proceed",
        clarification_recommended: "Clarification recommended",
        essential_information_missing: "Essential information missing"
    };
    const readiness = data.readiness || {};
    const readinessBadge = document.getElementById("readinessBadge");
    const knownStatus = Object.prototype.hasOwnProperty.call(
        readinessLabels,
        readiness.status
    );
    readinessBadge.dataset.status = knownStatus ? readiness.status : "unknown";
    readinessBadge.textContent = knownStatus
        ? readinessLabels[readiness.status]
        : "Readiness unavailable";
    renderList("readinessReasons", readiness.reasons);
    renderList("readinessBlockers", readiness.blockers);
    renderList("minimumQuestionsList", data.minimum_questions);

    renderClarity(data);
    renderPriorities(data.priorities);
    renderGapMap(data, assessedMessage);
}

function updateRepairProgress() {
    const total = repairInputs.length;
    const resolved = repairInputs.filter(({ input, unknown }) =>
        unknown.checked || input.value.trim().length > 0
    ).length;
    const percent = total ? (resolved / total) * 100 : 0;

    repairProgressLabel.textContent = `${resolved} of ${total} resolved`;
    repairProgressTrack.setAttribute("aria-valuemax", total);
    repairProgressTrack.setAttribute("aria-valuenow", resolved);
    repairProgressTrack.setAttribute(
        "aria-valuetext",
        `${resolved} of ${total} details resolved`
    );
    repairProgressBar.style.width = `${percent}%`;
}

function handleRepairFieldChange() {
    repairedMessage = "";
    repairOutcome.hidden = true;
    repairReassessmentStatus.hidden = true;
    updateRepairProgress();
}

function renderRepairFields(items) {
    repairFields.replaceChildren();
    repairInputs = [];
    repairedMessage = "";
    repairOutcome.hidden = true;
    repairReassessmentStatus.hidden = true;

    const details = Array.isArray(items)
        ? items.filter(item => typeof item === "string" && item.trim())
        : [];

    if (details.length === 0) {
        const emptyState = document.createElement("p");
        emptyState.className = "repair-empty";
        emptyState.textContent =
            "No missing details were reported. You can still create a draft for review.";
        repairFields.appendChild(emptyState);
    }

    details.forEach((detail, index) => {
        const field = document.createElement("div");
        field.className = "repair-field";

        const inputId = `repair-value-${index}`;
        const label = document.createElement("label");
        label.htmlFor = inputId;
        label.textContent = detail;

        const input = document.createElement("input");
        input.id = inputId;
        input.type = "text";
        input.maxLength = 1000;
        input.autocomplete = "off";
        input.placeholder = "Enter a confirmed detail";
        input.addEventListener("input", handleRepairFieldChange);

        const unknownId = `repair-unknown-${index}`;
        const unknownLabel = document.createElement("label");
        unknownLabel.className = "repair-unknown";
        unknownLabel.htmlFor = unknownId;

        const unknown = document.createElement("input");
        unknown.id = unknownId;
        unknown.type = "checkbox";
        unknown.addEventListener("change", () => {
            input.disabled = unknown.checked;
            handleRepairFieldChange();
        });

        unknownLabel.append(unknown, document.createTextNode(" I don't know this yet"));
        field.append(label, input, unknownLabel);
        repairFields.appendChild(field);
        repairInputs.push({ detail: detail.trim(), input, unknown });
    });

    repairFormError.hidden = true;
    updateRepairProgress();
}

function collectRepairDetails() {
    const confirmedDetails = [];
    const unknownDetails = [];

    for (const entry of repairInputs) {
        if (entry.unknown.checked) {
            unknownDetails.push(entry.detail);
        } else if (entry.input.value.trim()) {
            confirmedDetails.push({
                detail: entry.detail,
                value: entry.input.value.trim()
            });
        } else {
            repairFormError.textContent =
                `Add a confirmed value for “${entry.detail}” or mark it unknown.`;
            repairFormError.hidden = false;
            entry.input.focus();
            return null;
        }
    }

    repairFormError.hidden = true;
    return { confirmedDetails, unknownDetails };
}

function renderRepairComparison(original, repaired) {
    if (!repaired.startsWith(original)) {
        throw new Error("The repair response did not preserve the original message.");
    }

    repairBefore.textContent = original;
    repairAfter.replaceChildren(document.createTextNode(original));

    const addedText = repaired.slice(original.length);
    if (addedText) {
        const highlight = document.createElement("mark");
        highlight.className = "repair-added";
        highlight.textContent = addedText;
        repairAfter.appendChild(highlight);
    }
}

function renderUnresolvedDetails(details) {
    const uniqueDetails = [...new Set(details)];
    renderList("repairUnresolvedList", uniqueDetails);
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

    if (!language) {
        showError("The response language control is unavailable. Refresh the page and try again.");
        return;
    }

    analyzeBtn.disabled = true;
    analyzeBtn.textContent = "✦ Analyzing...";
    results.hidden = true;
    loading.hidden = false;
    loadingText.textContent = "Analyzing your message...";

    try {
        const data = await postJson("/analyze", {
            message: text,
            language: language.value,
            tone: tone.value
        });

        originalMessage = text;
        latestAnalysis = data;
        latestConfirmedInformation = [];
        whatIfDetail.value = "";
        whatIfError.hidden = true;
        whatIfResult.hidden = true;
        resolverFollowups.value = "";
        resolverError.hidden = true;
        resolverResult.hidden = true;
        renderAnalysis(data);
        renderRepairFields(data.missing_information);
        repairOutcome.hidden = true;
        results.hidden = false;
        notifyContextMateAnalysis();

        results.scrollIntoView({
            behavior: window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            ).matches ? "auto" : "smooth",
            block: "start"
        });

    } catch (error) {
        showError(error.message || "Analysis failed. Please try again.");

    } finally {
        loading.hidden = true;
        analyzeBtn.disabled = false;
        analyzeBtn.textContent = "✦ Analyze message";
    }
}

async function buildRepair() {
    const details = collectRepairDetails();
    if (!details) {
        return;
    }

    if (!tone || !language) {
        showError("The analysis controls are unavailable. Refresh the page and try again.");
        return;
    }

    errorBox.hidden = true;
    buildRepairBtn.disabled = true;
    loading.hidden = false;
    loadingText.textContent = "Building your draft...";
    repairReassessmentStatus.hidden = true;
    repairOutcome.hidden = true;
    repairedMessage = "";
    let draftCreated = false;

    try {
        const repair = await postJson("/repair", {
            message: originalMessage,
            confirmed_details: details.confirmedDetails,
            unknown_details: details.unknownDetails
        });

        if (typeof repair.repaired_message !== "string") {
            throw new Error("The server returned an invalid repair draft.");
        }

        if (!repair.repaired_message.startsWith(originalMessage)) {
            throw new Error("The repair response did not preserve the original message.");
        }

        repairedMessage = repair.repaired_message;
        latestConfirmedInformation = details.confirmedDetails;
        renderRepairComparison(originalMessage, repairedMessage);
        draftCreated = true;
        notifyContextMateAnalysis();
        renderUnresolvedDetails(details.unknownDetails);
        repairOutcome.hidden = false;
        loadingText.textContent = "Reassessing the repaired draft...";

        const reassessment = await postJson("/analyze", {
            message: repairedMessage,
            language: language.value,
            tone: tone.value
        });

        renderAnalysis(reassessment, repairedMessage);
        latestAnalysis = reassessment;
        notifyContextMateAnalysis();
        renderUnresolvedDetails([
            ...details.unknownDetails,
            ...(Array.isArray(reassessment.missing_information)
                ? reassessment.missing_information
                : [])
        ]);
        repairReassessmentStatus.textContent =
            "Reassessment complete. Unresolved items remain explicitly listed.";
        repairReassessmentStatus.hidden = false;
    } catch (error) {
        showError(error.message || "Unable to build or reassess the draft.");
        if (draftCreated) {
            repairReassessmentStatus.textContent =
                "The draft is available, but reassessment failed. Unknown details remain unresolved.";
            repairReassessmentStatus.hidden = false;
        }
    } finally {
        loading.hidden = true;
        buildRepairBtn.disabled = false;
    }
}

analyzeBtn.addEventListener("click", analyzeMessage);
buildRepairBtn.addEventListener("click", buildRepair);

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

copyRepairedBtn.addEventListener("click", async () => {
    try {
        await navigator.clipboard.writeText(repairedMessage);
        copyRepairedBtn.textContent = "✓ Copied!";
        setTimeout(() => {
            copyRepairedBtn.textContent = "Copy repaired message";
        }, 2000);
    } catch {
        showError("Unable to copy the repaired draft. Please copy it manually.");
    }
});

updateCounter();
// Animated clarity score

function renderClarity(data) {

    if (scoreFrame !== null) {
        cancelAnimationFrame(scoreFrame);
        scoreFrame = null;
    }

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
        } else {
            scoreFrame = null;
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

function createSvgNode(name, attributes = {}) {
    const node = document.createElementNS(
        "http://www.w3.org/2000/svg",
        name
    );
    Object.entries(attributes).forEach(([name, value]) => {
        node.setAttribute(name, String(value));
    });
    return node;
}

function renderGapMap(data, assessedMessage) {
    const svg = document.getElementById("gapMapSvg");
    const emptyState = document.getElementById("gapMapEmpty");
    if (!svg || !emptyState) {
        return;
    }

    const title = svg.querySelector("#gapMapSvgTitle");
    const description = svg.querySelector("#gapMapSvgDescription");
    svg.replaceChildren(title, description);
    emptyState.hidden = true;

    const categories = [
        {
            label: "Explicit instructions",
            items: data.assumption_analysis?.explicit_facts,
            destination: "studioDna",
            color: "#34d399"
        },
        {
            label: "Missing information",
            items: data.missing_information,
            destination: "studioAnalyze",
            color: "#fbbf24"
        },
        {
            label: "Unclear requirements",
            items: data.ambiguities,
            destination: "studioAnalyze",
            color: "#a78bfa"
        },
        {
            label: "Dependencies and blockers",
            items: data.readiness?.blockers,
            destination: "studioDna",
            color: "#fb7185"
        },
        {
            label: "Contradictions",
            items: data.contradictions,
            destination: "studioAnalyze",
            color: "#f87171"
        },
        {
            label: "Clarification questions",
            items: data.minimum_questions,
            destination: "studioAnalyze",
            color: "#60a5fa"
        }
    ];

    const connectors = createSvgNode("path", {
        d: "M200 72 V90 H20 V525",
        fill: "none",
        stroke: "#66518a",
        "stroke-width": 2
    });
    svg.appendChild(connectors);

    const root = createSvgNode("g");
    const rootRect = createSvgNode("rect", {
        x: 25, y: 12, width: 350, height: 60, rx: 14,
        fill: "#211a32", stroke: "#a78bfa", "stroke-width": 1.5
    });
    const rootTitle = createSvgNode("text", {
        x: 42, y: 36, fill: "#ede9fe", "font-size": 14,
        "font-weight": 700
    });
    rootTitle.textContent = "Analyzed message";
    const rootText = createSvgNode("text", {
        x: 42, y: 57, fill: "#bdb5d1", "font-size": 12
    });
    const messageSnippet = String(assessedMessage || data.summary || "")
        .replace(/\s+/g, " ")
        .trim();
    rootText.textContent = messageSnippet.length > 42
        ? `${messageSnippet.slice(0, 39)}...`
        : messageSnippet;
    const rootTooltip = createSvgNode("title");
    rootTooltip.textContent = messageSnippet || "No message available";
    root.append(rootRect, rootTitle, rootText, rootTooltip);
    svg.appendChild(root);

    categories.forEach((category, index) => {
        const values = Array.isArray(category.items) ? category.items : [];
        const y = 98 + (index * 78);
        const centerY = y + 34;
        const group = createSvgNode("g", {
            class: "gapmap-node",
            role: "button",
            tabindex: 0,
            "aria-label": `${category.label}: ${values.length} identified. Open related Context Studio details.`
        });
        const connector = createSvgNode("path", {
            d: `M20 ${centerY} H32`,
            fill: "none",
            stroke: category.color,
            "stroke-width": 2
        });
        const rect = createSvgNode("rect", {
            x: 32, y, width: 348, height: 68, rx: 12,
            fill: "#171523", stroke: `${category.color}88`,
            "stroke-width": 1.3
        });
        const label = createSvgNode("text", {
            x: 48, y: y + 24, fill: "#f0ecf8", "font-size": 13,
            "font-weight": 700
        });
        label.textContent = `${category.label} (${values.length})`;
        const preview = createSvgNode("text", {
            x: 48, y: y + 47, fill: "#aaa2bb", "font-size": 11
        });
        const previewText = values.slice(0, 2).join("; ") || "None identified";
        preview.textContent = previewText.length > 48
            ? `${previewText.slice(0, 45)}...`
            : previewText;
        const tooltip = createSvgNode("title");
        tooltip.textContent = values.length
            ? values.join("; ")
            : `${category.label}: none identified`;
        group.append(connector, rect, label, preview, tooltip);

        const openDetails = () => {
            const destination = document.getElementById(category.destination);
            if (destination) {
                destination.focus({ preventScroll: true });
                destination.scrollIntoView({
                    behavior: window.matchMedia(
                        "(prefers-reduced-motion: reduce)"
                    ).matches ? "auto" : "smooth",
                    block: "start"
                });
            }
        };
        group.addEventListener("click", openDetails);
        group.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openDetails();
            }
        });
        svg.appendChild(group);
    });

    description.textContent =
        "The original message connects to six categories of instructions, " +
        "missing information, uncertainty, blockers, contradictions, and questions.";
}

async function runWhatIfScenario() {
    const scenario = whatIfDetail.value.trim();
    whatIfError.hidden = true;
    whatIfResult.hidden = true;
    if (!scenario) {
        whatIfError.textContent = "Enter a hypothetical detail to simulate.";
        whatIfError.hidden = false;
        whatIfDetail.focus();
        return;
    }
    if (!latestAnalysis || !originalMessage) {
        whatIfError.textContent = "Analyze a message before running a scenario.";
        whatIfError.hidden = false;
        return;
    }

    const scenarioPrompt =
        `${originalMessage}\n\n` +
        `Hypothetical scenario only; this detail is not confirmed:\n${scenario}`;
    if (scenarioPrompt.length > 5000) {
        whatIfError.textContent =
            "The original message and scenario together exceed the analysis limit.";
        whatIfError.hidden = false;
        return;
    }

    runWhatIfBtn.disabled = true;
    runWhatIfBtn.textContent = "Simulating scenario...";
    try {
        const result = await postJson("/analyze", {
            message: scenarioPrompt,
            language: language.value,
            tone: tone.value
        });
        if (
            typeof result.clarity_score !== "number" ||
            !result.readiness ||
            !Array.isArray(result.missing_information)
        ) {
            throw new Error("The scenario response was incomplete.");
        }
        const change = result.clarity_score - latestAnalysis.clarity_score;
        const changeLabel = change > 0
            ? `up ${change} points`
            : change < 0
                ? `down ${Math.abs(change)} points`
                : "unchanged";
        document.getElementById("whatIfComparison").textContent =
            `Original estimate: ${latestAnalysis.clarity_score}/100. ` +
            `Hypothetical estimate: ${result.clarity_score}/100 (${changeLabel}).`;
        const readinessLabels = {
            ready: "Ready to proceed",
            clarification_recommended: "Clarification recommended",
            essential_information_missing: "Essential information missing"
        };
        document.getElementById("whatIfReadiness").textContent =
            `Hypothetical readiness: ${
                readinessLabels[result.readiness.status] || "Unavailable"
            }.`;
        renderList("whatIfGaps", result.missing_information);
        whatIfResult.hidden = false;
    } catch (error) {
        whatIfError.textContent =
            error.message || "Unable to simulate this scenario.";
        whatIfError.hidden = false;
    } finally {
        runWhatIfBtn.disabled = false;
        runWhatIfBtn.textContent = "Simulate scenario";
    }
}

function isValidResolution(data) {
    const listFields = [
        "resolved_gaps",
        "remaining_questions",
        "new_ambiguities",
        "contradictions"
    ];
    const validLists = listFields.every(field =>
        Array.isArray(data[field]) &&
        data[field].every(item => typeof item === "string")
    );
    const readiness = data.readiness;
    return validLists &&
        readiness &&
        ["ready", "clarification_recommended", "essential_information_missing"]
            .includes(readiness.status) &&
        Array.isArray(readiness.reasons) &&
        Array.isArray(readiness.blockers);
}

async function resolveConversation() {
    const followups = resolverFollowups.value.trim();
    resolverError.hidden = true;
    resolverResult.hidden = true;
    if (!originalMessage) {
        resolverError.textContent = "Analyze the original message first.";
        resolverError.hidden = false;
        return;
    }
    if (!followups) {
        resolverError.textContent = "Add at least one follow-up reply.";
        resolverError.hidden = false;
        resolverFollowups.focus();
        return;
    }

    resolveConversationBtn.disabled = true;
    resolveConversationBtn.textContent = "Resolving conversation...";
    try {
        const result = await postJson("/resolve", {
            original_message: originalMessage,
            followups,
            language: language.value
        });
        if (!isValidResolution(result)) {
            throw new Error("The conversation resolution response was invalid.");
        }
        renderList("resolverResolved", result.resolved_gaps);
        renderList("resolverRemaining", result.remaining_questions);
        renderList("resolverAmbiguities", result.new_ambiguities);
        renderList("resolverContradictions", result.contradictions);
        const badge = document.getElementById("resolverReadiness");
        badge.dataset.status = result.readiness.status;
        badge.textContent = {
            ready: "Ready to proceed",
            clarification_recommended: "Clarification recommended",
            essential_information_missing: "Essential information missing"
        }[result.readiness.status];
        resolverResult.hidden = false;
    } catch (error) {
        resolverError.textContent =
            error.message || "Unable to resolve this conversation.";
        resolverError.hidden = false;
    } finally {
        resolveConversationBtn.disabled = false;
        resolveConversationBtn.textContent = "Resolve conversation";
    }
}

whatIfDetail.addEventListener("input", () => {
    whatIfResult.hidden = true;
});
resolverFollowups.addEventListener("input", () => {
    resolverResult.hidden = true;
});
runWhatIfBtn.addEventListener("click", runWhatIfScenario);
resolveConversationBtn.addEventListener("click", resolveConversation);