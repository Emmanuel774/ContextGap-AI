(() => {
    const ids = [
        "cmLauncher", "cmPanel", "cmExpandBtn", "cmDockBtn", "cmCloseBtn",
        "cmResizeHandle", "cmContextStatus", "cmContextBadge", "cmShareBtn",
        "cmClearContextBtn", "cmClearBtn",
        "cmStarter",
        "cmMessages", "cmTyping", "cmError", "cmForm", "cmInput",
        "cmLanguage", "cmSendBtn", "cmConsentDialog", "cmConfirmShareBtn",
        "cmClearDialog", "cmConfirmClearBtn"
    ];
    const ui = Object.fromEntries(
        ids.map(id => [id, document.getElementById(id)])
    );

    if (Object.values(ui).some(element => !element)) {
        return;
    }

    let panelCloseTimer = null;
    let historyLoaded = false;
    let historyLoadPromise = null;
    let analysisUpdated = false;
    let requestPending = false;
    let availableContext = null;
    let contextConsent = false;
    let serverContextShared = false;
    let sharedAnalysisIsStale = false;
    let contextClearPending = false;
    let contextClearPromise = Promise.resolve(true);
    let resizingSidebar = false;

    function showError(message) {
        ui.cmError.textContent = message;
        ui.cmError.hidden = false;
    }

    function clearError() {
        ui.cmError.textContent = "";
        ui.cmError.hidden = true;
    }

    async function postChat(payload) {
        let response;
        try {
            response = await fetch("/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
        } catch {
            throw new Error(
                "Unable to reach ContextMate. Check your connection and try again."
            );
        }

        let data;
        try {
            data = await response.json();
        } catch {
            throw new Error("The server returned an unreadable response.");
        }

        if (!response.ok) {
            throw new Error(
                typeof data?.error === "string"
                    ? data.error
                    : `ContextMate request failed (${response.status}).`
            );
        }
        if (!data || typeof data !== "object" || Array.isArray(data)) {
            throw new Error("The server returned an invalid response.");
        }
        return data;
    }

    function appendInline(parent, text) {
        const pattern =
            /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\(https:\/\/[^)\s]+\))/g;
        let lastIndex = 0;

        for (const match of text.matchAll(pattern)) {
            const token = match[0];
            const index = match.index;
            parent.appendChild(document.createTextNode(text.slice(lastIndex, index)));

            if (token.startsWith("**")) {
                const strong = document.createElement("strong");
                strong.textContent = token.slice(2, -2);
                parent.appendChild(strong);
            } else if (token.startsWith("`")) {
                const code = document.createElement("code");
                code.textContent = token.slice(1, -1);
                parent.appendChild(code);
            } else if (token.startsWith("*")) {
                const emphasis = document.createElement("em");
                emphasis.textContent = token.slice(1, -1);
                parent.appendChild(emphasis);
            } else {
                const linkMatch = token.match(
                    /^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/
                );
                if (linkMatch) {
                    try {
                        const url = new URL(linkMatch[2]);
                        if (url.protocol === "https:") {
                            const link = document.createElement("a");
                            link.href = url.href;
                            link.target = "_blank";
                            link.rel = "noopener noreferrer";
                            link.textContent = linkMatch[1];
                            parent.appendChild(link);
                        } else {
                            parent.appendChild(document.createTextNode(token));
                        }
                    } catch {
                        parent.appendChild(document.createTextNode(token));
                    }
                } else {
                    parent.appendChild(document.createTextNode(token));
                }
            }
            lastIndex = index + token.length;
        }

        parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }

    function addCodeBlock(parent, codeText, language) {
        const wrapper = document.createElement("div");
        wrapper.className = "cm-code-block";
        const header = document.createElement("div");
        header.className = "cm-code-header";
        const languageLabel = document.createElement("span");
        languageLabel.textContent = language || "Code";
        const copyButton = document.createElement("button");
        copyButton.type = "button";
        copyButton.className = "cm-copy-button";
        copyButton.textContent = "Copy code";
        copyButton.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(codeText);
                copyButton.textContent = "Copied";
                window.setTimeout(() => {
                    copyButton.textContent = "Copy code";
                }, 1600);
            } catch {
                showError("Unable to copy code. Please select and copy it manually.");
            }
        });
        header.append(languageLabel, copyButton);

        const pre = document.createElement("pre");
        const code = document.createElement("code");
        code.textContent = codeText;
        pre.appendChild(code);
        wrapper.append(header, pre);
        parent.appendChild(wrapper);
    }

    function renderMarkdown(container, text) {
        const lines = text.split(/\r?\n/);
        let index = 0;

        while (index < lines.length) {
            const line = lines[index];
            if (!line.trim()) {
                index += 1;
                continue;
            }

            const fence = line.match(/^```([a-zA-Z0-9_-]*)\s*$/);
            if (fence) {
                const codeLines = [];
                index += 1;
                while (index < lines.length && !/^```\s*$/.test(lines[index])) {
                    codeLines.push(lines[index]);
                    index += 1;
                }
                if (index < lines.length) {
                    index += 1;
                }
                addCodeBlock(container, codeLines.join("\n"), fence[1]);
                continue;
            }

            const heading = line.match(/^(#{1,3})\s+(.+)$/);
            if (heading) {
                const element = document.createElement(
                    heading[1].length === 1 ? "h3" : "h4"
                );
                appendInline(element, heading[2]);
                container.appendChild(element);
                index += 1;
                continue;
            }

            if (/^\s*[-*]\s+/.test(line)) {
                const list = document.createElement("ul");
                while (index < lines.length && /^\s*[-*]\s+/.test(lines[index])) {
                    const item = document.createElement("li");
                    appendInline(item, lines[index].replace(/^\s*[-*]\s+/, ""));
                    list.appendChild(item);
                    index += 1;
                }
                container.appendChild(list);
                continue;
            }

            if (/^\s*\d+[.)]\s+/.test(line)) {
                const list = document.createElement("ol");
                while (
                    index < lines.length &&
                    /^\s*\d+[.)]\s+/.test(lines[index])
                ) {
                    const item = document.createElement("li");
                    appendInline(item, lines[index].replace(/^\s*\d+[.)]\s+/, ""));
                    list.appendChild(item);
                    index += 1;
                }
                container.appendChild(list);
                continue;
            }

            const paragraph = document.createElement("p");
            appendInline(paragraph, line);
            index += 1;
            while (
                index < lines.length &&
                lines[index].trim() &&
                !/^```/.test(lines[index]) &&
                !/^(#{1,3})\s+/.test(lines[index]) &&
                !/^\s*[-*]\s+/.test(lines[index]) &&
                !/^\s*\d+[.)]\s+/.test(lines[index])
            ) {
                paragraph.appendChild(document.createElement("br"));
                appendInline(paragraph, lines[index]);
                index += 1;
            }
            container.appendChild(paragraph);
        }
    }

    function followupSuggestions(latestQuestion, isContextShared) {
        const normalized = latestQuestion.toLowerCase();
        let suggestions;
        if (/\b(code|program|error|bug|python|javascript|function)\b/.test(normalized)) {
            suggestions = [
                "Explain that step by step.",
                "Show a simpler example."
            ];
        } else if (/\b(translate|translation|language|meaning)\b/.test(normalized)) {
            suggestions = [
                "Explain the translation choices.",
                "Give me a more natural phrasing."
            ];
        } else if (/\b(write|draft|email|reply|tone)\b/.test(normalized)) {
            suggestions = [
                "Make it more concise.",
                "Make the tone warmer."
            ];
        } else {
            suggestions = [
                "Give me a concrete example.",
                "Explain the key idea more simply."
            ];
        }
        if (isContextShared) {
            suggestions.push("How does this relate to my shared analysis?");
        }
        return suggestions.slice(0, 3);
    }

    function appendMessage(role, text, options = {}) {
        const bubble = document.createElement("article");
        bubble.className = `cm-message cm-message-${role}`;
        const label = document.createElement("span");
        label.className = "cm-message-label";
        label.textContent = role === "assistant" ? "ContextMate" : "You";
        const body = document.createElement("div");
        body.className = "cm-message-body";

        if (role === "assistant") {
            renderMarkdown(body, text);
            const copyButton = document.createElement("button");
            copyButton.type = "button";
            copyButton.className = "cm-copy-button cm-response-copy";
            copyButton.textContent = "Copy response";
            copyButton.addEventListener("click", async () => {
                try {
                    await navigator.clipboard.writeText(text);
                    copyButton.textContent = "Copied";
                    window.setTimeout(() => {
                        copyButton.textContent = "Copy response";
                    }, 1600);
                } catch {
                    showError("Unable to copy. Please select and copy the response.");
                }
            });
            bubble.append(label, body, copyButton);
            if (options.allowRegenerate) {
                const regenerateButton = document.createElement("button");
                regenerateButton.type = "button";
                regenerateButton.className = "cm-copy-button cm-regenerate-button";
                regenerateButton.textContent = "Regenerate response";
                regenerateButton.addEventListener(
                    "click",
                    regenerateResponse
                );
                bubble.appendChild(regenerateButton);

                const followups = document.createElement("div");
                followups.className = "cm-followups";
                followups.setAttribute("aria-label", "Suggested follow-up questions");
                followupSuggestions(
                    options.latestQuestion || "",
                    options.contextShared === true
                ).forEach(prompt => {
                    const button = document.createElement("button");
                    button.type = "button";
                    button.className = "cm-followup-button";
                    button.textContent = prompt;
                    button.addEventListener("click", () => {
                        ui.cmInput.value = prompt;
                        ui.cmForm.requestSubmit();
                    });
                    followups.appendChild(button);
                });
                bubble.appendChild(followups);
            }
        } else {
            body.textContent = text;
            bubble.append(label, body);
        }

        ui.cmMessages.appendChild(bubble);
        ui.cmMessages.scrollTop = ui.cmMessages.scrollHeight;
        return bubble;
    }

    function renderHistory(history, contextShared = false) {
        if (!Array.isArray(history)) {
            throw new Error("The server returned invalid conversation history.");
        }
        ui.cmMessages.replaceChildren();
        let latestAssistantIndex = -1;
        for (let index = history.length - 1; index >= 0; index -= 1) {
            if (history[index]?.role === "assistant") {
                latestAssistantIndex = index;
                break;
            }
        }
        history.forEach((item, index) => {
            if (
                item &&
                (item.role === "user" || item.role === "assistant") &&
                typeof item.content === "string"
            ) {
                const latestQuestion = item.role === "assistant"
                    ? history.slice(0, index).reverse().find(
                        previous => previous?.role === "user"
                    )?.content || ""
                    : "";
                appendMessage(item.role, item.content, {
                    allowRegenerate: index === latestAssistantIndex,
                    latestQuestion,
                    contextShared
                });
            }
        });
        ui.cmStarter.hidden = ui.cmMessages.childElementCount > 0;
    }

    function updateContextStatus() {
        const isShared = serverContextShared || contextConsent;
        ui.cmContextBadge.hidden = !isShared;
        ui.cmShareBtn.disabled =
            (!availableContext && !serverContextShared) || contextClearPending;
        ui.cmClearContextBtn.hidden = !isShared;
        ui.cmShareBtn.textContent = isShared ? "Update shared analysis" : "Share analysis";
        ui.cmContextStatus.textContent = sharedAnalysisIsStale
            ? "The previous analysis is still shared. Remove it before continuing."
            : contextConsent
            ? "Analysis will be shared with your next message and follow-ups."
            : serverContextShared
                ? "Analysis is shared for this temporary conversation."
                : availableContext
                    ? "Analysis is available; it has not been shared."
                    : "No analysis has been shared.";
    }

    function loadHistory() {
        if (historyLoaded) {
            return Promise.resolve(true);
        }
        if (historyLoadPromise) {
            return historyLoadPromise;
        }
        historyLoadPromise = (async () => {
            try {
                const data = await postChat({ action: "history" });
                serverContextShared = data.context_shared === true;
                renderHistory(data.history, serverContextShared);
                historyLoaded = true;
                if (serverContextShared && analysisUpdated) {
                    await clearOldSharedContext();
                } else {
                    updateContextStatus();
                }
                return true;
            } catch (error) {
                showError(error.message);
                return false;
            } finally {
                historyLoadPromise = null;
            }
        })();
        return historyLoadPromise;
    }

    function clearOldSharedContext() {
        if (contextClearPending) {
            return contextClearPromise;
        }
        if (!serverContextShared) {
            return Promise.resolve(true);
        }

        sharedAnalysisIsStale = true;
        contextClearPending = true;
        ui.cmSendBtn.disabled = true;
        ui.cmClearContextBtn.disabled = true;
        updateContextStatus();
        contextClearPromise = postChat({ action: "clear_context" })
            .then(() => {
                serverContextShared = false;
                sharedAnalysisIsStale = false;
                return true;
            })
            .catch(error => {
                serverContextShared = true;
                showError(error.message);
                return false;
            })
            .finally(() => {
                contextClearPending = false;
                updateContextStatus();
                ui.cmSendBtn.disabled = requestPending;
            });
        return contextClearPromise;
    }

    function openPanel() {
        window.clearTimeout(panelCloseTimer);
        ui.cmPanel.hidden = false;
        ui.cmLauncher.setAttribute("aria-expanded", "true");
        window.requestAnimationFrame(() => ui.cmPanel.classList.add("is-open"));
        loadHistory();
        ui.cmInput.focus();
    }

    function setDocked(docked) {
        const canDock = window.matchMedia("(min-width: 761px)").matches;
        const shouldDock = docked && canDock;
        document.body.classList.toggle("cm-layout-docked", shouldDock);
        ui.cmPanel.classList.toggle("cm-docked", shouldDock);
        ui.cmDockBtn.setAttribute("aria-pressed", String(shouldDock));
        ui.cmDockBtn.setAttribute(
            "aria-label",
            shouldDock ? "Return chat to overlay" : "Dock chat as a sidebar"
        );
        ui.cmLauncher.hidden = shouldDock;
    }

    function setSidebarWidth(width) {
        const max = Math.max(280, Math.min(620, window.innerWidth - 360));
        const min = Math.min(320, max);
        const nextWidth = Math.round(Math.max(min, Math.min(max, width)));
        document.documentElement.style.setProperty(
            "--cm-sidebar-width",
            `${nextWidth}px`
        );
        ui.cmResizeHandle.setAttribute("aria-valuemax", max);
        ui.cmResizeHandle.setAttribute("aria-valuemin", min);
        ui.cmResizeHandle.setAttribute("aria-valuenow", nextWidth);
    }

    function closePanel() {
        setDocked(false);
        ui.cmPanel.classList.remove("is-open");
        ui.cmLauncher.setAttribute("aria-expanded", "false");
        ui.cmLauncher.focus();
        const reducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches;
        if (reducedMotion) {
            ui.cmPanel.hidden = true;
        } else {
            panelCloseTimer = window.setTimeout(() => {
                ui.cmPanel.hidden = true;
            }, 220);
        }
    }

    function showTyping(isTyping) {
        ui.cmTyping.hidden = !isTyping;
        ui.cmSendBtn.disabled = isTyping || contextClearPending;
        ui.cmInput.disabled = isTyping;
        ui.cmClearContextBtn.disabled = isTyping || contextClearPending;
        ui.cmClearBtn.disabled = isTyping;
    }

    async function sendMessage(text) {
        if (contextClearPending || sharedAnalysisIsStale) {
            showError(
                "Remove the previously shared analysis before sending another message."
            );
            return;
        }
        clearError();
        requestPending = true;
        showTyping(true);
        let localUserBubble = null;
        try {
            if (!(await loadHistory())) {
                throw new Error(
                    "Could not load this chat session. Please try again."
                );
            }
            if (!(await contextClearPromise)) {
                throw new Error(
                    "The previous shared analysis could not be removed. Please try again."
                );
            }
            ui.cmStarter.hidden = true;
            localUserBubble = appendMessage("user", text);
            const payload = {
                message: text,
                response_language: ui.cmLanguage.value,
                share_context: contextConsent || serverContextShared
            };
            if (contextConsent && availableContext) {
                payload.context = availableContext;
                serverContextShared = true;
                contextConsent = false;
                sharedAnalysisIsStale = false;
                updateContextStatus();
            }
            const data = await postChat(payload);
            if (
                typeof data.response !== "string" ||
                !Array.isArray(data.history) ||
                typeof data.context_shared !== "boolean"
            ) {
                throw new Error("The server returned an invalid chat response.");
            }
            serverContextShared = data.context_shared;
            renderHistory(data.history, serverContextShared);
            updateContextStatus();
            historyLoaded = true;
        } catch (error) {
            localUserBubble?.remove();
            ui.cmInput.value = text;
            ui.cmInput.focus();
            ui.cmStarter.hidden = ui.cmMessages.childElementCount > 0;
            showError(error.message || "ContextMate could not respond.");
        } finally {
            requestPending = false;
            showTyping(false);
        }
    }

    async function regenerateResponse() {
        if (requestPending || contextClearPending) {
            return;
        }
        clearError();
        requestPending = true;
        showTyping(true);
        try {
            const data = await postChat({ action: "regenerate" });
            if (
                typeof data.response !== "string" ||
                !Array.isArray(data.history) ||
                typeof data.context_shared !== "boolean"
            ) {
                throw new Error("The server returned an invalid chat response.");
            }
            serverContextShared = data.context_shared;
            renderHistory(data.history, serverContextShared);
            updateContextStatus();
        } catch (error) {
            showError(error.message || "Unable to regenerate the reply.");
        } finally {
            requestPending = false;
            showTyping(false);
        }
    }

    ui.cmLauncher.addEventListener("click", () => {
        if (ui.cmPanel.hidden) {
            openPanel();
        } else {
            closePanel();
        }
    });
    ui.cmCloseBtn.addEventListener("click", closePanel);

    ui.cmExpandBtn.addEventListener("click", () => {
        const expanded = ui.cmPanel.classList.toggle("cm-expanded");
        ui.cmExpandBtn.setAttribute("aria-pressed", String(expanded));
        ui.cmExpandBtn.setAttribute(
            "aria-label",
            expanded ? "Exit full-screen chat" : "Full-screen chat"
        );
    });

    ui.cmDockBtn.addEventListener("click", () => {
        setDocked(!ui.cmPanel.classList.contains("cm-docked"));
    });

    ui.cmResizeHandle.addEventListener("pointerdown", event => {
        if (!ui.cmPanel.classList.contains("cm-docked")) {
            return;
        }
        event.preventDefault();
        resizingSidebar = true;
        ui.cmResizeHandle.setPointerCapture(event.pointerId);
        setSidebarWidth(window.innerWidth - event.clientX);
    });
    ui.cmResizeHandle.addEventListener("pointermove", event => {
        if (resizingSidebar) {
            setSidebarWidth(window.innerWidth - event.clientX);
        }
    });
    const stopResizing = () => {
        resizingSidebar = false;
    };
    ui.cmResizeHandle.addEventListener("pointerup", stopResizing);
    ui.cmResizeHandle.addEventListener("pointercancel", stopResizing);
    ui.cmResizeHandle.addEventListener("keydown", event => {
        if (!ui.cmPanel.classList.contains("cm-docked")) {
            return;
        }
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            const currentWidth = ui.cmPanel.getBoundingClientRect().width;
            setSidebarWidth(
                currentWidth + (event.key === "ArrowLeft" ? 20 : -20)
            );
        }
    });
    window.addEventListener("resize", () => {
        if (ui.cmPanel.classList.contains("cm-docked")) {
            setSidebarWidth(ui.cmPanel.getBoundingClientRect().width);
        }
        if (!window.matchMedia("(min-width: 761px)").matches) {
            setDocked(false);
        }
    });

    document.addEventListener("keydown", event => {
        if (
            event.key === "Escape" &&
            !ui.cmPanel.hidden &&
            !ui.cmConsentDialog.open &&
            !ui.cmClearDialog.open
        ) {
            closePanel();
        }
    });

    document.querySelectorAll("[data-prompt]").forEach(button => {
        button.addEventListener("click", () => {
            ui.cmInput.value = button.dataset.prompt || "";
            ui.cmInput.focus();
        });
    });

    ui.cmForm.addEventListener("submit", event => {
        event.preventDefault();
        if (requestPending) {
            return;
        }
        if (contextClearPending || sharedAnalysisIsStale) {
            showError(
                "Remove the previously shared analysis before sending another message."
            );
            return;
        }
        const text = ui.cmInput.value.trim();
        if (!text) {
            showError("Write a message before sending.");
            ui.cmInput.focus();
            return;
        }
        ui.cmInput.value = "";
        sendMessage(text);
    });

    ui.cmInput.addEventListener("keydown", event => {
        if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.isComposing
        ) {
            event.preventDefault();
            ui.cmForm.requestSubmit();
        }
    });

    ui.cmShareBtn.addEventListener("click", () => {
        if (!availableContext && !serverContextShared) {
            showError("Analyze a message before sharing it with ContextMate.");
            return;
        }
        clearError();
        ui.cmConsentDialog.showModal();
    });

    ui.cmConfirmShareBtn.addEventListener("click", () => {
        contextConsent = true;
        sharedAnalysisIsStale = false;
        ui.cmConsentDialog.close();
        updateContextStatus();
        ui.cmInput.focus();
    });

    ui.cmClearContextBtn.addEventListener("click", async () => {
        clearError();
        contextClearPending = true;
        contextClearPromise = (async () => {
            try {
                await postChat({ action: "clear_context" });
                contextConsent = false;
                serverContextShared = false;
                sharedAnalysisIsStale = false;
                updateContextStatus();
                return true;
            } catch (error) {
                showError(error.message);
                return false;
            } finally {
                contextClearPending = false;
                ui.cmSendBtn.disabled = requestPending;
                ui.cmClearContextBtn.disabled = requestPending;
            }
        })();
        showTyping(false);
        ui.cmClearContextBtn.disabled = true;
        await contextClearPromise;
    });

    ui.cmClearBtn.addEventListener("click", () => {
        ui.cmClearDialog.showModal();
    });
    ui.cmConfirmClearBtn.addEventListener("click", async () => {
        clearError();
        try {
            await postChat({ action: "clear" });
            contextConsent = false;
            serverContextShared = false;
            sharedAnalysisIsStale = false;
            renderHistory([], false);
            historyLoaded = true;
            updateContextStatus();
            ui.cmClearDialog.close();
        } catch (error) {
            showError(error.message);
        }
    });

    window.addEventListener("contextgap:analysis-updated", event => {
        const context = event.detail?.context;
        if (!context || typeof context.original_message !== "string") {
            return;
        }
        availableContext = context;
        analysisUpdated = true;
        contextConsent = false;
        if (serverContextShared) {
            clearOldSharedContext();
        } else {
            sharedAnalysisIsStale = false;
            contextClearPromise = Promise.resolve(true);
        }
        updateContextStatus();
        clearError();
    });

    updateContextStatus();
})();
