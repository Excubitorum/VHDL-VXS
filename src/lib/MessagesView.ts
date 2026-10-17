import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import * as pathUtils from './PathUtils';
import * as vivado from './VivadoUtils';
import * as xpr from './XprUtils';
import * as messageUtils from './MessageUtils';
import { logError } from './LogUtils';

/** Data shown by the webview of the messages view */
type messagesViewData = {
    /** Text shown if there are no messages */
    emptyText: string;
    /** True if messages of the vivado sessions started by the extension exist, they can be discarded */
    hasSessionMessages: boolean;
    categories: messageUtils.messageGroup[];
};

/** Messages sent by the webview */
type webviewMessage = {
    type: 'ready' | 'openFile' | 'openLog' | 'copy' | 'discard';
    file?: string;
    line?: number;
    key?: string;
    text?: string;
};

// Minimal time between two updates while vivado writes messages
const REFRESH_DELAY: number = 1000;

/**
 * @brief View showing the messages of vivado like the messages window of the vivado GUI: the messages of the vivado commands
 * started by the extension, of the synthesis, the implementation (grouped by run and step) and of the simulation. The view is a
 * webview, so it can show the severity filters of the vivado GUI. It is updated while vivado writes the messages.
 */
export class VivadoMessagesViewProvider implements vscode.WebviewViewProvider, vscode.Disposable {
    public static readonly viewType: string = 'vivadoMessages';

    private view: vscode.WebviewView | undefined = undefined;
    private projectFile: string | null = null;
    private watcher: vscode.FileSystemWatcher | undefined = undefined;
    private refreshTimer: NodeJS.Timeout | undefined = undefined;
    private readonly reader: messageUtils.MessageReader = new messageUtils.MessageReader();
    private data: messagesViewData = { emptyText: '', hasSessionMessages: false, categories: [] };
    // Data sent to the webview the last time, the same data isn't sent again (the webview would be rebuilt)
    private postedData: string = '';

    constructor(private readonly context: vscode.ExtensionContext) { }

    /** The categories of messages shown in the view */
    get categories(): messageUtils.messageGroup[] {
        return this.data.categories;
    }

    resolveWebviewView(webviewView: vscode.WebviewView): void {
        this.view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'res')]
        };

        webviewView.webview.html = this.getHtml(webviewView.webview);
        webviewView.webview.onDidReceiveMessage((message: webviewMessage) => this.onMessage(message));

        // The webview isn't updated while it is hidden
        webviewView.onDidChangeVisibility(() => {
            if (webviewView.visible) { this.refresh(true); }
        });

        webviewView.onDidDispose(() => {
            this.view = undefined;
        });
    }

    /**
     * @brief Sets the project whose messages are shown, the messages are updated
     *
     * @param currentProjectPath Workspace path to the active project or null if no project is selected
     */
    updateProject(currentProjectPath: string | null): void {
        const projectFile: string | null = currentProjectPath === null ? null : pathUtils.getAbsolutePath(currentProjectPath);

        if (projectFile !== this.projectFile) {
            this.projectFile = projectFile;
            this.watchProject();
        }

        this.refresh();
    }

    /**
     * @brief Watches the message files of the project, so the view is updated while vivado writes messages
     */
    private watchProject(): void {
        this.watcher?.dispose();
        this.watcher = undefined;

        if (this.projectFile === null) { return; }

        this.watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(path.dirname(this.projectFile)), '**/{*.pb,simulate.log}'));
        this.watcher.onDidChange(() => this.scheduleRefresh());
        this.watcher.onDidCreate(() => this.scheduleRefresh());
        this.watcher.onDidDelete(() => this.scheduleRefresh());
    }

    /**
     * @brief Updates the view after a short delay, all changes during the delay are shown with one update
     */
    private scheduleRefresh(): void {
        if (this.refreshTimer !== undefined) { return; }

        this.refreshTimer = setTimeout(() => {
            this.refreshTimer = undefined;
            this.refresh();
        }, REFRESH_DELAY);
    }

    /**
     * @brief Reads the messages of the active project and shows them, if the view is visible. The number of errors is shown as
     * badge of the view, also while the view is hidden.
     *
     * @param force If true, the messages are also sent to the webview if they didn't change (e.g. if the webview was reloaded)
     */
    refresh(force: boolean = false): void {
        if (this.view === undefined) { return; }

        this.data = this.getData();

        const errors: number = countErrors(this.data.categories);
        this.view.badge = errors === 0 ? undefined : { value: errors, tooltip: errors + (errors === 1 ? ' error' : ' errors') + ' in the messages of vivado' };

        if (!this.view.visible) { return; }

        const data: string = JSON.stringify(this.data);
        if (!force && data === this.postedData) { return; }

        this.postedData = data;
        this.view.webview.postMessage({ type: 'data', data: this.data });
    }

    /**
     * @brief Reads the messages of the active project
     */
    private getData(): messagesViewData {
        if (this.projectFile === null) {
            return { emptyText: 'No vivado project selected.', hasSessionMessages: false, categories: [] };
        }

        let project: xpr.vivadoProject;

        try {
            project = xpr.readProject(this.projectFile);
        }
        catch {
            return { emptyText: 'Unable to read the vivado project.', hasSessionMessages: false, categories: [] };
        }

        const includeSimulation: boolean = vscode.workspace.getConfiguration('vhdl-vxs').get<boolean>('xsimFeatureFlag') ?? true;
        const sources: messageUtils.messageSource[] = messageUtils.getMessageSources(project, includeSimulation);
        const sessionDirectory: string = messageUtils.getSessionDirectory(project.projectFile);

        return {
            emptyText: 'No messages yet. Compile, analyse or simulate the project to see the messages of vivado.',
            hasSessionMessages: sources.some(source => xpr.isSamePath(path.dirname(source.file), sessionDirectory)),
            categories: this.reader.read(sources, vivado.getDisplayPath)
        };
    }

    /**
     * @brief Handles the messages of the webview
     */
    private async onMessage(message: webviewMessage): Promise<void> {
        switch (message.type) {
            case 'ready':
                this.refresh(true);
                break;

            case 'openFile':
                if (message.file !== undefined) { await this.openFile(message.file, message.line); }
                break;

            case 'openLog':
                if (message.key !== undefined) { await this.openLog(message.key); }
                break;

            case 'copy':
                if (message.text !== undefined) { await vscode.env.clipboard.writeText(message.text); }
                break;

            case 'discard':
                this.discardSessionMessages();
                break;
        }
    }

    /**
     * @brief Opens a file referenced by a message
     *
     * @param file Absolute path of the file
     * @param line Line to show (starting at 1) or undefined to open the file at the start
     */
    private async openFile(file: string, line: number | undefined): Promise<void> {
        if (!fs.existsSync(file)) {
            logError('The file "' + file + '" doesn\'t exist!');
            return;
        }

        const position: vscode.Position = new vscode.Position(Math.max((line ?? 1) - 1, 0), 0);
        await vscode.window.showTextDocument(vscode.Uri.file(file), { preview: true, selection: new vscode.Range(position, position) });
    }

    /**
     * @brief Opens the log of a message group, steps of an implementation are shown at the start of the step
     *
     * @param key The key of the group
     */
    async openLog(key: string): Promise<void> {
        const log: messageUtils.messageLog | undefined = findGroup(this.data.categories, key)?.log;

        if (log === undefined || !fs.existsSync(log.file)) {
            logError('No log file found for "' + key + '"!');
            return;
        }

        const document: vscode.TextDocument = await vscode.workspace.openTextDocument(vscode.Uri.file(log.file));
        let line: number = 0;

        if (log.search !== undefined) {
            let occurrence: number = 0;

            for (let index = 0; index < document.lineCount; index++) {
                if (document.lineAt(index).text.startsWith(log.search) && ++occurrence === log.occurrence) {
                    line = index;
                    break;
                }
            }
        }

        const position: vscode.Position = new vscode.Position(line, 0);
        await vscode.window.showTextDocument(document, { preview: true, selection: new vscode.Range(position, position) });
    }

    /**
     * @brief Discards the messages of the vivado sessions started by the extension (compilation and analysis), like "Discard
     * User-Created Messages" of the vivado GUI. The messages of the runs are kept.
     */
    private discardSessionMessages(): void {
        if (this.projectFile === null) { return; }

        const compileDeleted: boolean = messageUtils.deleteSessionFiles(this.projectFile, 'compile');
        const analysisDeleted: boolean = messageUtils.deleteSessionFiles(this.projectFile, 'analysis');

        if (!compileDeleted || !analysisDeleted) {
            logError('Unable to discard the messages, is a compilation or analysis still running?');
        }

        this.refresh();
    }

    /**
     * @brief Creates the html of the webview, the content is created by res/messages.js
     */
    private getHtml(webview: vscode.Webview): string {
        const nonce: string = crypto.randomBytes(16).toString('hex');
        const resource = (file: string): vscode.Uri => webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'res', file));

        return [
            '<!DOCTYPE html>',
            '<html lang="en">',
            '<head>',
            '<meta charset="UTF-8">',
            '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src ' + webview.cspSource + '; script-src \'nonce-' + nonce + '\';">',
            '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
            '<link href="' + resource('messages.css') + '" rel="stylesheet">',
            '<title>Messages</title>',
            '</head>',
            '<body>',
            '<div id="toolbar"></div>',
            '<div id="search-bar" hidden><input id="search" type="text" placeholder="Search messages" aria-label="Search messages" spellcheck="false"></div>',
            '<div id="tree" role="tree" tabindex="0" aria-label="Messages"></div>',
            '<div id="empty" hidden></div>',
            '<script nonce="' + nonce + '" src="' + resource('messages.js') + '"></script>',
            '</body>',
            '</html>'
        ].join('\n');
    }

    dispose(): void {
        this.watcher?.dispose();
        if (this.refreshTimer !== undefined) { clearTimeout(this.refreshTimer); }
    }
}

/**
 * @brief Counts the errors of the message groups and their subgroups
 */
function countErrors(groups: messageUtils.messageGroup[]): number {
    return groups.reduce((count, group) => count + group.messages.filter(message => message.severity === 'error').length + countErrors(group.groups), 0);
}

/**
 * @brief Searches a group of the message tree by its key
 */
function findGroup(groups: messageUtils.messageGroup[], key: string): messageUtils.messageGroup | undefined {
    for (const group of groups) {
        if (group.key === key) { return group; }

        const child: messageUtils.messageGroup | undefined = findGroup(group.groups, key);
        if (child !== undefined) { return child; }
    }

    return undefined;
}
