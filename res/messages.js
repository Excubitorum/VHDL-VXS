/*
 * Webview of the "Messages" view (src/lib/MessagesView.ts), built like the messages window of the vivado GUI: a toolbar with
 * the severity filters and a tree of the messages grouped by category, run and step. The extension sends the messages, the
 * filters, the search and the grouping of messages with the same ID are applied here.
 */
(function () {
    // eslint-disable-next-line no-undef
    const vscode = acquireVsCodeApi();

    const SEVERITIES = ['error', 'criticalWarning', 'warning', 'info', 'status'];
    const SEVERITY_LABELS = { error: 'Error', criticalWarning: 'Critical Warning', warning: 'Warning', info: 'Info', status: 'Status' };
    const SEVERITY_PREFIXES = { error: 'ERROR', criticalWarning: 'CRITICAL WARNING', warning: 'WARNING', info: 'INFO', status: 'STATUS' };
    const COUNT_NAMES = { error: ['error', 'errors'], criticalWarning: ['critical warning', 'critical warnings'], warning: ['warning', 'warnings'], info: ['info', 'infos'], status: ['status', 'status'] };

    // Indentation of one level of the tree in pixels
    const INDENT = 12;

    const triangle = 'M8 1.5 15 14H1z M7.25 5.5h1.5v4.5h-1.5z M7.25 11.25h1.5v1.5h-1.5z';
    const ICONS = {
        chevron: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        folder: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 3.5h4.3l1.5 1.5h7.2v7.5a.5.5 0 0 1-.5.5h-12a.5.5 0 0 1-.5-.5z" fill="none" stroke="currentColor" stroke-linejoin="round"/>BADGE</svg>',
        error: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z M5.47 4.4 8 6.94 10.53 4.4 11.6 5.47 9.06 8 11.6 10.53 10.53 11.6 8 9.06 5.47 11.6 4.4 10.53 6.94 8 4.4 5.47z"/></svg>',
        criticalWarning: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="' + triangle + '"/></svg>',
        warning: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="' + triangle + '"/></svg>',
        info: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M8 7v4.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="8" cy="4.9" r=".85" fill="currentColor"/></svg>',
        status: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="5.3" cy="8" r=".9" fill="currentColor"/><circle cx="8" cy="8" r=".9" fill="currentColor"/><circle cx="10.7" cy="8" r=".9" fill="currentColor"/></svg>',
        check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        search: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.75" cy="6.75" r="4.25" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M9.9 9.9 14 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
        collapseAll: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.5 8 6l3.5-3.5M4.5 13.5 8 10l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        expandAll: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 6 8 2.5 11.5 6M4.5 10 8 13.5 11.5 10" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        groupById: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3.5h7M6 8h7.5M6 12.5h7.5M3.5 3.5v9H6M3.5 8H6" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        openLog: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 1.5h6l3 3v10h-9z M9.5 1.5v3h3 M5.5 7.5h5 M5.5 9.5h5 M5.5 11.5h3.5" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/></svg>',
        discard: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'
    };

    const state = loadState();
    let data = { emptyText: '', hasSessionMessages: false, categories: [] };
    // Rows currently shown and their elements, used for the selection and the keyboard navigation
    let rows = [];
    let rowElements = new Map();
    let firstData = true;

    const toolbar = document.getElementById('toolbar');
    const searchBar = document.getElementById('search-bar');
    const searchInput = document.getElementById('search');
    const tree = document.getElementById('tree');
    const empty = document.getElementById('empty');

    const tools = {};
    const filterElements = {};
    let showAllButton;

    /**
     * Loads the state of the view (filters, expanded groups, ...), it is kept while the view is hidden
     */
    function loadState() {
        const saved = vscode.getState() || {};

        return {
            filters: Object.assign({ error: true, criticalWarning: true, warning: true, info: true, status: false }, saved.filters),
            // Groups expanded or collapsed by the user, the other groups use the default (or the last collapse/expand all)
            expanded: saved.expanded || {},
            allExpanded: saved.allExpanded === undefined ? null : saved.allExpanded,
            groupById: saved.groupById === undefined ? true : saved.groupById,
            searchVisible: saved.searchVisible === true,
            search: saved.search || '',
            selected: saved.selected,
            scrollTop: saved.scrollTop || 0
        };
    }

    function saveState() {
        vscode.setState(state);
    }

    /**
     * Creates an element with a class and an optional text
     */
    function createElement(tag, className, text) {
        const element = document.createElement(tag);
        if (className) { element.className = className; }
        if (text !== undefined) { element.textContent = text; }
        return element;
    }

    function createIcon(className, svg) {
        const icon = createElement('span', 'icon ' + className);
        icon.innerHTML = svg;
        return icon;
    }

    /**
     * Creates the toolbar: tools, severity filters and "Show All"
     */
    function createToolbar() {
        const toolGroup = createElement('div', 'tools');
        const addTool = (name, title, toggle, action) => {
            const button = createElement('button', 'tool');
            button.type = 'button';
            button.title = title;
            button.setAttribute('aria-label', title);
            if (toggle) { button.setAttribute('aria-pressed', 'false'); }
            button.innerHTML = ICONS[name];
            button.addEventListener('click', action);
            toolGroup.appendChild(button);
            tools[name] = button;
        };

        addTool('search', 'Search (Ctrl+F)', true, () => setSearchVisible(!state.searchVisible));
        addTool('collapseAll', 'Collapse All', false, () => setAllExpanded(false));
        addTool('expandAll', 'Expand All', false, () => setAllExpanded(true));
        addTool('groupById', 'Group Messages by ID', true, () => {
            state.groupById = !state.groupById;
            saveState();
            render();
        });
        addTool('openLog', 'Open Log of the Selected Run or Step', false, openSelectedLog);
        addTool('discard', 'Discard Messages of Vivado Commands and Elaborated Design', false, () => vscode.postMessage({ type: 'discard' }));
        toolbar.appendChild(toolGroup);

        const filterGroup = createElement('div', 'filters');

        for (const severity of SEVERITIES) {
            const label = createElement('label', 'filter');
            const input = createElement('input');
            input.type = 'checkbox';
            input.addEventListener('change', () => {
                state.filters[severity] = input.checked;
                saveState();
                render();
            });

            const checkbox = createElement('span', 'checkbox');
            checkbox.innerHTML = ICONS.check;

            const text = createElement('span', 'filter-text');
            label.append(input, checkbox, createIcon('severity-' + severity, ICONS[severity]), text);
            filterGroup.appendChild(label);
            filterElements[severity] = { label: label, input: input, text: text };
        }

        showAllButton = createElement('button', 'show-all', 'Show All');
        showAllButton.type = 'button';
        showAllButton.title = 'Show messages of all severities';
        showAllButton.addEventListener('click', () => {
            for (const severity of SEVERITIES) { state.filters[severity] = true; }
            saveState();
            render();
        });
        filterGroup.appendChild(showAllButton);
        toolbar.appendChild(filterGroup);
    }

    /**
     * Updates the counts of the severity filters and the state of the tools
     */
    function updateToolbar() {
        const counts = {};
        const countGroup = (group) => {
            for (const message of group.messages) { counts[message.severity] = (counts[message.severity] || 0) + 1; }
            group.groups.forEach(countGroup);
        };
        data.categories.forEach(countGroup);

        let visibleFilters = 0;

        for (const severity of SEVERITIES) {
            const element = filterElements[severity];
            const count = counts[severity] || 0;

            // Like in vivado only the severities of existing messages are shown
            element.label.hidden = count === 0;
            element.input.checked = state.filters[severity];
            element.text.textContent = SEVERITY_LABELS[severity] + ' (' + count + ')';
            if (count > 0) { visibleFilters++; }
        }

        showAllButton.hidden = visibleFilters === 0;
        tools.search.setAttribute('aria-pressed', String(state.searchVisible));
        tools.groupById.setAttribute('aria-pressed', String(state.groupById));
        tools.openLog.disabled = getSelectedRow()?.logKey === undefined;
        tools.discard.disabled = !data.hasSessionMessages;
    }

    /**
     * Gets the text of a message in the format of the log, links are written with the absolute path of their file
     */
    function getMessageText(message) {
        const text = message.parts.map(part => typeof part === 'string' ? part : part.file.replaceAll('\\', '/') + (part.line === undefined ? '' : ':' + part.line)).join('');
        return SEVERITY_PREFIXES[message.severity] + ': ' + (message.id === undefined ? '' : '[' + message.id + '] ') + text;
    }

    /**
     * Gets the text shown for a message, used for the search
     */
    function getDisplayText(message) {
        return (message.id === undefined ? '' : '[' + message.id + '] ') + message.parts.map(part => typeof part === 'string' ? part : part.text).join('');
    }

    function getCountText(counts) {
        return SEVERITIES.filter(severity => counts[severity]).map(severity => counts[severity] + ' ' + COUNT_NAMES[severity][counts[severity] === 1 ? 0 : 1]).join(', ');
    }

    /**
     * Applies the severity filters and the search to a group, groups without visible messages are removed
     */
    function filterGroup(group, search) {
        const messages = [];

        group.messages.forEach((message, index) => {
            if (state.filters[message.severity] && (search === '' || getDisplayText(message).toLowerCase().includes(search))) {
                messages.push({ message: message, index: index });
            }
        });

        const groups = group.groups.map(child => filterGroup(child, search)).filter(child => child.total > 0);
        const counts = {};

        for (const entry of messages) { counts[entry.message.severity] = (counts[entry.message.severity] || 0) + 1; }
        for (const child of groups) {
            for (const severity of SEVERITIES) { counts[severity] = (counts[severity] || 0) + (child.counts[severity] || 0); }
        }

        const total = SEVERITIES.reduce((sum, severity) => sum + (counts[severity] || 0), 0);
        return { group: group, messages: messages, groups: groups, counts: counts, total: total };
    }

    /**
     * Groups messages with the same ID like vivado: the first message is shown with the number of the other messages
     */
    function groupMessages(messages) {
        if (!state.groupById) { return messages.map(entry => [entry]); }

        const entries = [];
        const entriesById = new Map();

        for (const entry of messages) {
            if (entry.message.id === undefined) {
                entries.push([entry]);
                continue;
            }

            const id = entry.message.severity + ' ' + entry.message.id;
            const similar = entriesById.get(id);

            if (similar !== undefined) {
                similar.push(entry);
            }
            else {
                entriesById.set(id, [entry]);
                entries.push(entriesById.get(id));
            }
        }

        return entries;
    }

    function isExpanded(key, defaultValue, searching) {
        if (searching) { return true; }
        if (state.expanded[key] !== undefined) { return state.expanded[key]; }
        if (state.allExpanded !== null) { return state.allExpanded; }
        return defaultValue;
    }

    /**
     * Creates the rows shown in the tree
     */
    function buildRows() {
        const search = state.searchVisible ? state.search.trim().toLowerCase() : '';
        const searching = search !== '';
        const result = [];

        const addGroup = (item, depth, parentKey) => {
            const key = 'g:' + item.group.key;
            // Categories and groups with errors are expanded by default
            const expanded = isExpanded(key, depth === 0 || item.counts.error > 0, searching);
            const logKey = item.group.log ? item.group.key : undefined;

            result.push({ key: key, kind: 'group', depth: depth, item: item, expandable: true, expanded: expanded, parentKey: parentKey, logKey: logKey });
            if (!expanded) { return; }

            for (const child of item.groups) { addGroup(child, depth + 1, key); }

            for (const similar of groupMessages(item.messages)) {
                const first = similar[0];
                const messageKey = 'm:' + item.group.key + '#' + first.index;

                if (similar.length === 1) {
                    result.push({ key: messageKey, kind: 'message', depth: depth + 1, message: first.message, parentKey: key, logKey: logKey });
                    continue;
                }

                const similarKey = 's:' + item.group.key + '#' + first.message.severity + ' ' + first.message.id;
                const similarExpanded = isExpanded(similarKey, false, false);
                result.push({ key: similarKey, kind: 'similar', depth: depth + 1, message: first.message, similar: similar, expandable: true, expanded: similarExpanded, parentKey: key, logKey: logKey });

                if (!similarExpanded) { continue; }

                for (const entry of similar) {
                    result.push({ key: 'm:' + item.group.key + '#' + entry.index, kind: 'message', depth: depth + 2, message: entry.message, parentKey: similarKey, logKey: logKey });
                }
            }
        };

        for (const category of data.categories) {
            const item = filterGroup(category, search);
            if (item.total > 0) { addGroup(item, 0, undefined); }
        }

        return result;
    }

    function getRowText(row) {
        if (row.kind === 'group') { return row.item.group.label + ' (' + getCountText(row.item.counts) + ')'; }
        if (row.kind === 'similar') { return row.similar.map(entry => getMessageText(entry.message)).join('\n'); }
        return getMessageText(row.message);
    }

    function getGroupTooltip(item) {
        const lines = [item.group.label + ' (' + getCountText(item.counts) + ')'];

        if (item.group.files.length > 0) {
            lines.push('', ...item.group.files, 'Last change: ' + new Date(item.group.time).toLocaleString());
        }

        return lines.join('\n');
    }

    /**
     * Creates the text of a message with the links to the referenced files
     */
    function createMessageText(message) {
        const text = createElement('span', 'text');
        if (message.id !== undefined) { text.appendChild(createElement('span', 'message-id', '[' + message.id + '] ')); }

        for (const part of message.parts) {
            if (typeof part === 'string') {
                text.append(part);
                continue;
            }

            const link = createElement('span', 'link', part.text);
            link.dataset.file = part.file;
            if (part.line !== undefined) { link.dataset.line = String(part.line); }
            link.title = 'Open ' + part.file + (part.line === undefined ? '' : ':' + part.line);
            text.appendChild(link);
        }

        return text;
    }

    function createRowElement(row, index) {
        const element = createElement('div', 'row');
        element.id = 'row-' + index;
        element.setAttribute('role', 'treeitem');
        element.setAttribute('aria-level', String(row.depth + 1));
        element.setAttribute('aria-selected', String(row.key === state.selected));
        element.style.paddingLeft = (row.depth * INDENT + 4) + 'px';
        element.dataset.key = row.key;
        element.dataset.vscodeContext = JSON.stringify({ webviewSection: 'messageRow', vxsHasLog: row.logKey !== undefined, key: row.logKey, text: getRowText(row), preventDefaultContextMenuItems: true });

        const twistie = createElement('span', 'twistie');

        if (row.expandable) {
            element.setAttribute('aria-expanded', String(row.expanded));
            twistie.innerHTML = ICONS.chevron;
            if (row.expanded) { twistie.classList.add('expanded'); }
        }

        element.appendChild(twistie);

        if (row.kind === 'group') {
            const counts = row.item.counts;
            const worst = ['error', 'criticalWarning', 'warning'].find(severity => counts[severity] > 0);
            const badge = worst === undefined ? '' : '<circle cx="4" cy="12" r="2.6" fill="currentColor" class="severity-' + worst + '"/>';

            element.append(createIcon('folder', ICONS.folder.replace('BADGE', badge)), createElement('span', 'label', row.item.group.label), createElement('span', 'description', '(' + getCountText(counts) + ')'));
            element.title = getGroupTooltip(row.item);
            return element;
        }

        element.append(createIcon('severity-' + row.message.severity, ICONS[row.message.severity]), createMessageText(row.message));

        if (row.kind === 'similar') {
            element.appendChild(createElement('span', 'description', '(' + (row.similar.length - 1) + ' more like this)'));
        }

        element.title = getRowText(row);
        return element;
    }

    /**
     * Shows the messages with the current filters
     */
    function render() {
        rows = buildRows();
        rowElements = new Map();

        const scrollTop = tree.scrollTop;
        const fragment = document.createDocumentFragment();

        rows.forEach((row, index) => {
            const element = createRowElement(row, index);
            rowElements.set(row.key, element);
            fragment.appendChild(element);
        });

        tree.replaceChildren(fragment);
        tree.scrollTop = scrollTop;
        updateActiveDescendant();

        if (data.categories.length === 0) {
            empty.textContent = data.emptyText;
        }
        else if (rows.length === 0) {
            empty.textContent = state.searchVisible && state.search.trim() !== '' ? 'No messages match the search.' : 'No messages match the selected severities.';
        }

        empty.hidden = rows.length > 0;
        tree.hidden = rows.length === 0;
        updateToolbar();
    }

    function getSelectedRow() {
        return rows.find(row => row.key === state.selected);
    }

    function updateActiveDescendant() {
        const element = rowElements.get(state.selected);

        if (element !== undefined) { tree.setAttribute('aria-activedescendant', element.id); }
        else { tree.removeAttribute('aria-activedescendant'); }
    }

    function select(key) {
        rowElements.get(state.selected)?.setAttribute('aria-selected', 'false');
        state.selected = key;

        const element = rowElements.get(key);
        if (element !== undefined) {
            element.setAttribute('aria-selected', 'true');
            element.scrollIntoView({ block: 'nearest' });
        }

        updateActiveDescendant();
        tools.openLog.disabled = getSelectedRow()?.logKey === undefined;
        saveState();
    }

    function setExpanded(row, expanded) {
        state.expanded[row.key] = expanded;
        saveState();
        render();
    }

    function setAllExpanded(expanded) {
        state.expanded = {};
        state.allExpanded = expanded;
        saveState();
        render();
    }

    function setSearchVisible(visible) {
        state.searchVisible = visible;
        searchBar.hidden = !visible;
        saveState();
        render();

        if (visible) {
            searchInput.focus();
            searchInput.select();
        }
        else {
            tree.focus();
        }
    }

    function openLink(link) {
        vscode.postMessage({ type: 'openFile', file: link.dataset.file, line: link.dataset.line === undefined ? undefined : Number(link.dataset.line) });
    }

    /**
     * Opens the first file referenced by the message of a row
     */
    function openFirstLink(row) {
        const link = rowElements.get(row.key)?.querySelector('.link');
        if (link) { openLink(link); }
    }

    function openSelectedLog() {
        const row = getSelectedRow();
        if (row?.logKey !== undefined) { vscode.postMessage({ type: 'openLog', key: row.logKey }); }
    }

    function rowFromEvent(event) {
        const element = event.target.closest('.row');
        return element ? rows.find(row => row.key === element.dataset.key) : undefined;
    }

    tree.addEventListener('click', event => {
        const row = rowFromEvent(event);
        if (row === undefined) { return; }

        select(row.key);

        const link = event.target.closest('.link');
        if (link) { openLink(link); return; }
        if (row.expandable) { setExpanded(row, !row.expanded); }
    });

    tree.addEventListener('dblclick', event => {
        const row = rowFromEvent(event);
        if (row !== undefined && row.kind === 'message' && !event.target.closest('.link')) { openFirstLink(row); }
    });

    // Rows clicked with the right mouse button are selected, so the context menu belongs to the selected row
    tree.addEventListener('contextmenu', event => {
        const row = rowFromEvent(event);
        if (row !== undefined) { select(row.key); }
    });

    tree.addEventListener('keydown', event => {
        const index = rows.findIndex(row => row.key === state.selected);
        const row = rows[index];
        const move = (newIndex) => {
            if (rows.length === 0) { return; }
            select(rows[Math.max(0, Math.min(rows.length - 1, newIndex))].key);
        };

        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') {
            if (row !== undefined) { vscode.postMessage({ type: 'copy', text: getRowText(row) }); }
        }
        else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
            setSearchVisible(true);
        }
        else if (event.key === 'ArrowDown') { move(index + 1); }
        else if (event.key === 'ArrowUp') { move(index < 0 ? 0 : index - 1); }
        else if (event.key === 'Home') { move(0); }
        else if (event.key === 'End') { move(rows.length - 1); }
        else if (event.key === 'PageDown' || event.key === 'PageUp') {
            const pageRows = Math.max(1, Math.floor(tree.clientHeight / 22) - 1);
            move(index + (event.key === 'PageDown' ? pageRows : -pageRows));
        }
        else if (event.key === 'ArrowRight' && row !== undefined) {
            if (row.expandable && !row.expanded) { setExpanded(row, true); }
            else if (row.expandable) { move(index + 1); }
        }
        else if (event.key === 'ArrowLeft' && row !== undefined) {
            if (row.expandable && row.expanded) { setExpanded(row, false); }
            else if (row.parentKey !== undefined) { select(row.parentKey); }
        }
        else if ((event.key === 'Enter' || event.key === ' ') && row !== undefined) {
            if (row.expandable) { setExpanded(row, !row.expanded); }
            else { openFirstLink(row); }
        }
        else {
            return;
        }

        event.preventDefault();
    });

    let scrollTimer;
    tree.addEventListener('scroll', () => {
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => {
            state.scrollTop = tree.scrollTop;
            saveState();
        }, 200);
    });

    let searchTimer;
    searchInput.addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            state.search = searchInput.value;
            saveState();
            render();
        }, 150);
    });

    searchInput.addEventListener('keydown', event => {
        if (event.key === 'Escape') { setSearchVisible(false); }
        if (event.key === 'ArrowDown' || event.key === 'Enter') {
            event.preventDefault();
            tree.focus();
            if (state.selected === undefined && rows.length > 0) { select(rows[0].key); }
        }
    });

    window.addEventListener('keydown', event => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f' && event.target !== tree) {
            event.preventDefault();
            setSearchVisible(true);
        }
    });

    window.addEventListener('message', event => {
        if (event.data.type !== 'data') { return; }

        data = event.data.data;
        render();

        // The scroll position is restored when the view is shown again
        if (firstData) {
            firstData = false;
            tree.scrollTop = state.scrollTop;
        }
    });

    createToolbar();
    searchBar.hidden = !state.searchVisible;
    searchInput.value = state.search;
    render();
    vscode.postMessage({ type: 'ready' });
}());
