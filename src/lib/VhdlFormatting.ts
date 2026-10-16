/*
 * Options of the VHDL formatter (VHDL-QQS issue #65). The document is formatted by VHDL_lang (vhdl_lang --format), which has no
 * options: it writes keywords in lower case, keeps the case of all other words, doesn't align anything and writes every port,
 * generic and parameter on its own line. The options are applied to the output of VHDL_lang afterwards, they use the names and
 * values of the archived "VHDL Formatter" extension (vhdl.formatter.*) and format like it (e.g. DefaultCase writes the first
 * letter in upper case, comments at the end of aligned lines are aligned as well).
 *
 * This file must not import vscode, so it can be tested without a running instance of vs code.
 */

/** DefaultCase: first letter in upper case (like the archived VHDL Formatter), KeepCase: as written in the file */
export type caseOption = 'UpperCase' | 'LowerCase' | 'DefaultCase' | 'KeepCase';
export type newLineOption = 'NewLine' | 'NoNewLine' | 'None';
export type alignModeOption = 'Local' | 'Global';

export interface formatterOptions {
    /** Insert a new line at the end of the file, if it is missing */
    insertFinalNewline: boolean;
    /** Align ':', ':=', '<=', '=>' and the comments at the end of consecutive lines in the whole file */
    alignAll: boolean;
    /** Align the declarations of ports */
    alignPort: boolean;
    /** Align the declarations of generics */
    alignGeneric: boolean;
    /** Align the parameters of functions */
    alignFunction: boolean;
    /** Align the parameters of procedures */
    alignProcedure: boolean;
    /** Local: consecutive lines are aligned, Global: all lines of a block are aligned (also across blank lines and comments) */
    alignMode: alignModeOption;
    /** Case of the keywords */
    keywordCase: caseOption;
    /** Case of the standard type names (e.g. std_logic) */
    typeNameCase: caseOption;
    /** NewLine writes the "(" of "port (" and "port map (" on its own line, NoNewLine and None keep "port (" */
    newLinePort: newLineOption;
    /** NewLine writes the "(" of "generic (" and "generic map (" on its own line, NoNewLine and None keep "generic (" */
    newLineGeneric: newLineOption;
    /** Lists in parentheses spanning multiple lines (e.g. aggregates with comments): "(" ends the line, every line of the list is indented and ")" starts a line */
    newLineAggregate: boolean;
}

/** Options that keep the output of VHDL_lang unchanged */
export const DEFAULT_FORMATTER_OPTIONS: formatterOptions = {
    insertFinalNewline: false,
    alignAll: false,
    alignPort: false,
    alignGeneric: false,
    alignFunction: false,
    alignProcedure: false,
    alignMode: 'Local',
    keywordCase: 'LowerCase',
    typeNameCase: 'KeepCase',
    newLinePort: 'None',
    newLineGeneric: 'None',
    newLineAggregate: false
};

/** Reserved words of VHDL-2019 (including PSL) */
const RESERVED_WORDS: Set<string> = new Set<string>([
    'abs', 'access', 'after', 'alias', 'all', 'and', 'architecture', 'array', 'assert', 'assume', 'assume_guarantee', 'attribute',
    'begin', 'block', 'body', 'buffer', 'bus', 'case', 'component', 'configuration', 'constant', 'context', 'cover', 'default',
    'disconnect', 'downto', 'else', 'elsif', 'end', 'entity', 'exit', 'fairness', 'file', 'for', 'force', 'function', 'generate',
    'generic', 'group', 'guarded', 'if', 'impure', 'in', 'inertial', 'inout', 'is', 'label', 'library', 'linkage', 'literal', 'loop',
    'map', 'mod', 'nand', 'new', 'next', 'nor', 'not', 'null', 'of', 'on', 'open', 'or', 'others', 'out', 'package', 'parameter',
    'port', 'postponed', 'private', 'procedure', 'process', 'property', 'protected', 'pure', 'range', 'record', 'register', 'reject',
    'release', 'rem', 'report', 'restrict', 'restrict_guarantee', 'return', 'rol', 'ror', 'select', 'sequence', 'severity', 'shared',
    'signal', 'sla', 'sll', 'sra', 'srl', 'strong', 'subtype', 'then', 'to', 'transport', 'type', 'unaffected', 'units', 'until',
    'use', 'variable', 'view', 'vmode', 'vprop', 'vunit', 'wait', 'when', 'while', 'with', 'xnor', 'xor'
]);

/** Type names of the standard and IEEE packages */
const TYPE_NAMES: Set<string> = new Set<string>([
    'bit', 'bit_vector', 'boolean', 'boolean_vector', 'character', 'delay_length', 'file_open_kind', 'file_open_status', 'float',
    'float32', 'float64', 'float128', 'integer', 'integer_vector', 'line', 'natural', 'positive', 'real', 'real_vector', 'severity_level',
    'sfixed', 'signed', 'std_logic', 'std_logic_vector', 'std_ulogic', 'std_ulogic_vector', 'string', 'text', 'time', 'time_vector',
    'ufixed', 'unsigned'
]);

/** Words that start a declaration containing ':' and ':=' */
const DECLARATION_WORDS: Set<string> = new Set<string>(['signal', 'constant', 'variable', 'shared', 'file', 'alias', 'attribute']);

/** Indentation of VHDL_lang (one level) */
const INDENT: string = '    ';

/** Compound delimiters, longer delimiters first */
const COMPOUND_DELIMITERS: string[] = ['?/=', '?<=', '?>=', '<=', '>=', ':=', '=>', '/=', '**', '<>', '?=', '?<', '?>', '??', '<<', '>>'];

type tokenKind = 'word' | 'extendedIdentifier' | 'string' | 'character' | 'number' | 'comment' | 'delimiter' | 'space' | 'newline';

export interface vhdlToken {
    kind: tokenKind;
    text: string;
}

type sign = ':' | ':=' | '<=' | '=>';

interface vhdlLine {
    /** Leading white space */
    indent: string;
    /** Tokens of the line without the indentation and the line break */
    tokens: vhdlToken[];
    /** Line break at the end of the line, empty for the last line */
    newline: string;
}

type regionKind = 'port' | 'generic' | 'function' | 'procedure';

interface region {
    kind: regionKind;
    /** Index of the line ending with the opening parenthesis */
    open: number;
    /** Index of the line containing the closing parenthesis */
    close: number;
}

/**
 * @brief Gets the end of a string literal or an extended identifier, a doubled quote doesn't end it. An unterminated literal
 * ends at the end of the line.
 */
function getEndOfQuoted(text: string, start: number, quote: string): number {
    let index: number = start + 1;

    while (index < text.length) {
        const char: string = text[index];

        if (char === '\n' || char === '\r') { return index; }

        if (char === quote) {
            if (text[index + 1] !== quote) { return index + 1; }
            index++;
        }

        index++;
    }

    return text.length;
}

/**
 * @brief Gets the end of a number, including based literals (e.g. 16#FF#) and exponents
 */
function getEndOfNumber(text: string, start: number): number {
    const integerFormat: RegExp = /[0-9][0-9_]*/y;
    integerFormat.lastIndex = start;
    let end: number = start + integerFormat.exec(text)![0].length;

    if (text[end] === '#') {
        const baseEnd: number = text.indexOf('#', end + 1);
        if (baseEnd < 0) { return end; }
        end = baseEnd + 1;
    }
    else if (text[end] === '.' && /[0-9]/.test(text[end + 1] ?? '')) {
        const fractionFormat: RegExp = /\.[0-9][0-9_]*/y;
        fractionFormat.lastIndex = end;
        end += fractionFormat.exec(text)![0].length;
    }

    const exponentFormat: RegExp = /[eE][+-]?[0-9][0-9_]*/y;
    exponentFormat.lastIndex = end;
    const exponent: RegExpExecArray | null = exponentFormat.exec(text);

    return exponent === null ? end : end + exponent[0].length;
}

/**
 * @brief Checks if a token ends a name, a following apostrophe is an attribute (e.g. clk'event) and no character literal
 */
function isEndOfName(token: vhdlToken | undefined): boolean {
    if (token === undefined) { return false; }
    if (token.kind === 'extendedIdentifier') { return true; }
    if (token.kind === 'word') { return !RESERVED_WORDS.has(token.text.toLowerCase()); }

    return token.kind === 'delimiter' && (token.text === ')' || token.text === ']');
}

/**
 * @brief Splits VHDL source code into tokens. Joining the texts of all tokens results in the source code again.
 *
 * @param text The source code
 *
 * @returns All tokens, including white space, line breaks and comments
 */
export function tokenize(text: string): vhdlToken[] {
    const tokens: vhdlToken[] = [];
    let index: number = 0;

    // The last token that isn't white space or a comment, used to distinguish character literals from attributes
    let lastCodeToken: vhdlToken | undefined = undefined;

    const push = (kind: tokenKind, end: number): void => {
        const token: vhdlToken = { kind: kind, text: text.substring(index, end) };
        tokens.push(token);
        if (kind !== 'space' && kind !== 'newline' && kind !== 'comment') { lastCodeToken = token; }
        index = end;
    };

    const matchEnd = (format: RegExp): number => {
        format.lastIndex = index;
        return index + format.exec(text)![0].length;
    };

    while (index < text.length) {
        const char: string = text[index];
        const next: string = text[index + 1] ?? '';

        if (char === '\r' && next === '\n') { push('newline', index + 2); }
        else if (char === '\n' || char === '\r') { push('newline', index + 1); }
        else if (/[ \t\f\v ]/.test(char)) { push('space', matchEnd(/[ \t\f\v ]+/y)); }
        else if (char === '-' && next === '-') { push('comment', matchEnd(/[^\r\n]*/y)); }
        else if (char === '/' && next === '*') {
            const commentEnd: number = text.indexOf('*/', index + 2);
            push('comment', commentEnd < 0 ? text.length : commentEnd + 2);
        }
        else if (char === '"') { push('string', getEndOfQuoted(text, index, '"')); }
        else if (char === '\\') { push('extendedIdentifier', getEndOfQuoted(text, index, '\\')); }
        else if (char === '\'' && text[index + 2] === '\'' && !isEndOfName(lastCodeToken)) { push('character', index + 3); }
        else if (/[A-Za-z]/.test(char)) { push('word', matchEnd(/[A-Za-z0-9_]+/y)); }
        else if (/[0-9]/.test(char)) { push('number', getEndOfNumber(text, index)); }
        else {
            const delimiter: string = COMPOUND_DELIMITERS.find(compound => text.startsWith(compound, index)) ?? char;
            push('delimiter', index + delimiter.length);
        }
    }

    return tokens;
}

/**
 * @brief Converts a text to a case
 */
function toCase(text: string, option: caseOption): string {
    if (option === 'UpperCase') { return text.toUpperCase(); }
    if (option === 'LowerCase') { return text.toLowerCase(); }
    if (option === 'DefaultCase') { return text.charAt(0).toUpperCase() + text.substring(1).toLowerCase(); }

    return text;
}

/**
 * @brief Changes the case of all words of a set
 */
function changeCase(tokens: vhdlToken[], words: Set<string>, option: caseOption): void {
    if (option === 'KeepCase') { return; }

    for (const token of tokens) {
        if (token.kind === 'word' && words.has(token.text.toLowerCase())) {
            token.text = toCase(token.text, option);
        }
    }
}

/**
 * @brief Restores the case of the words of the source code, VHDL_lang writes keywords in lower case. This is only possible if
 * VHDL_lang didn't add or remove words.
 *
 * @param sourceTokens Tokens of the source code
 * @param formattedTokens Tokens of the code formatted by VHDL_lang, the case of the words is changed
 *
 * @returns True if the case was restored
 */
function restoreCase(sourceTokens: vhdlToken[], formattedTokens: vhdlToken[]): boolean {
    const sourceWords: vhdlToken[] = sourceTokens.filter(token => token.kind === 'word');
    const formattedWords: vhdlToken[] = formattedTokens.filter(token => token.kind === 'word');

    if (sourceWords.length !== formattedWords.length) { return false; }

    for (let index = 0; index < sourceWords.length; index++) {
        if (sourceWords[index].text.toLowerCase() !== formattedWords[index].text.toLowerCase()) { return false; }
    }

    formattedWords.forEach((token, index) => { token.text = sourceWords[index].text; });
    return true;
}

/**
 * @brief Splits tokens into lines
 */
function splitLines(tokens: vhdlToken[]): vhdlLine[] {
    const lines: vhdlLine[] = [];
    let current: vhdlLine = { indent: '', tokens: [], newline: '' };

    for (const token of tokens) {
        if (token.kind === 'newline') {
            current.newline = token.text;
            lines.push(current);
            current = { indent: '', tokens: [], newline: '' };
        }
        else if (token.kind === 'space' && current.tokens.length === 0 && current.indent === '') {
            current.indent = token.text;
        }
        else {
            current.tokens.push(token);
        }
    }

    lines.push(current);
    return lines;
}

/**
 * @brief Joins lines to text
 */
function joinLines(lines: vhdlLine[]): string {
    return lines.map(line => line.indent + getText(line.tokens) + line.newline).join('');
}

/**
 * @brief Joins tokens to text
 */
function getText(tokens: vhdlToken[]): string {
    return tokens.map(token => token.text).join('');
}

/**
 * @brief Removes white space at the start and the end of tokens
 */
function trimTokens(tokens: vhdlToken[]): vhdlToken[] {
    let start: number = 0;
    let end: number = tokens.length;

    while (start < end && tokens[start].kind === 'space') { start++; }
    while (end > start && tokens[end - 1].kind === 'space') { end--; }

    return tokens.slice(start, end);
}

/**
 * @brief Gets the tokens of a line that are code (no white space and no comments)
 */
function getCodeTokens(line: vhdlLine): vhdlToken[] {
    return line.tokens.filter(token => token.kind !== 'space' && token.kind !== 'comment');
}

/**
 * @brief Creates a white space token
 */
function createSpace(length: number): vhdlToken {
    return { kind: 'space', text: ' '.repeat(Math.max(length, 1)) };
}

/**
 * @brief Checks if a line contains only a comment
 */
function isCommentLine(line: vhdlLine): boolean {
    return line.tokens.length > 0 && line.tokens.every(token => token.kind === 'comment' || token.kind === 'space');
}

/**
 * @brief Checks if a line is empty
 */
function isBlankLine(line: vhdlLine): boolean {
    return line.tokens.every(token => token.kind === 'space');
}

/**
 * @brief Finds the first sign of a line outside of parentheses
 *
 * @returns The index of the token or -1 if the line doesn't contain the sign
 */
function findSign(tokens: vhdlToken[], signText: sign): number {
    let depth: number = 0;

    for (let index = 0; index < tokens.length; index++) {
        const token: vhdlToken = tokens[index];
        if (token.kind !== 'delimiter') { continue; }

        if (token.text === '(') { depth++; }
        else if (token.text === ')') { depth--; }
        else if (depth === 0 && token.text === signText) { return index; }
    }

    return -1;
}

/**
 * @brief Checks if the sign of a line is aligned with the signs of other lines. In the whole file only declarations,
 * interface declarations, assignments and associations are aligned, e.g. not the comparison in "if a <= b then".
 */
function canAlignInFile(line: vhdlLine, signText: sign): boolean {
    const first: vhdlToken | undefined = line.tokens[0];
    if (first === undefined || (first.kind !== 'word' && first.kind !== 'extendedIdentifier') || findSign(line.tokens, signText) < 0) { return false; }

    const word: string = first.text.toLowerCase();
    const isName: boolean = first.kind === 'extendedIdentifier' || !RESERVED_WORDS.has(word);

    switch (signText) {
        case ':':
        case ':=':
            return isName || DECLARATION_WORDS.has(word);
        case '<=':
            return isName;
        case '=>':
            return isName || word === 'when' || word === 'others';
    }
}

/**
 * @brief Checks if the sign of a line inside of a port, generic or parameter list is aligned
 */
function canAlignInRegion(line: vhdlLine, signText: sign): boolean {
    const first: vhdlToken | undefined = line.tokens[0];
    return first !== undefined && (first.kind === 'word' || first.kind === 'extendedIdentifier') && findSign(line.tokens, signText) >= 0;
}

/**
 * @brief Groups the lines whose signs are aligned with each other. All lines of a group have the same indentation.
 *
 * @param lines All lines
 * @param start Index of the first line to group
 * @param end Index after the last line to group
 * @param canAlign Checks if the sign of a line can be aligned
 * @param mode Local: groups of consecutive lines, Global: all lines of a block (until the indentation gets smaller)
 *
 * @returns The groups (indices of the lines)
 */
function getAlignGroups(lines: vhdlLine[], start: number, end: number, canAlign: (line: vhdlLine) => boolean, mode: alignModeOption): number[][] {
    const groups: number[][] = [];

    if (mode === 'Local') {
        let group: number[] = [];

        for (let index = start; index < end; index++) {
            const line: vhdlLine = lines[index];

            if (canAlign(line) && (group.length === 0 || lines[group[0]].indent === line.indent)) {
                group.push(index);
                continue;
            }

            if (group.length > 0) { groups.push(group); }
            group = canAlign(line) ? [index] : [];
        }

        if (group.length > 0) { groups.push(group); }
        return groups;
    }

    // Global: one group per indentation, a group ends at the end of its block (a line with smaller indentation). Blank lines,
    // comments, other statements and deeper blocks (e.g. a process between two assignments) don't end a group.
    const openGroups: Map<string, number[]> = new Map<string, number[]>();

    for (let index = start; index < end; index++) {
        const line: vhdlLine = lines[index];
        if (isBlankLine(line) || isCommentLine(line)) { continue; }

        for (const [indent, group] of openGroups) {
            if (indent.length > line.indent.length || (indent.length === line.indent.length && indent !== line.indent)) {
                groups.push(group);
                openGroups.delete(indent);
            }
        }

        if (canAlign(line)) {
            const group: number[] = openGroups.get(line.indent) ?? [];
            group.push(index);
            openGroups.set(line.indent, group);
        }
    }

    groups.push(...openGroups.values());
    return groups;
}

/**
 * @brief Aligns a sign in a group of lines: the sign is placed one space after the longest text before the sign, followed by one
 * space. Like the archived VHDL Formatter, the modes of interface declarations (in, out, ...) aren't aligned.
 */
function alignSign(lines: vhdlLine[], group: number[], signText: sign): void {
    const parts: { line: vhdlLine; before: vhdlToken[]; sign: vhdlToken; after: vhdlToken[] }[] = group.map(index => {
        const line: vhdlLine = lines[index];
        const signIndex: number = findSign(line.tokens, signText);

        return {
            line: line,
            before: trimTokens(line.tokens.slice(0, signIndex)),
            sign: line.tokens[signIndex],
            after: trimTokens(line.tokens.slice(signIndex + 1))
        };
    });

    const width: number = Math.max(...parts.map(part => getText(part.before).length));

    for (const part of parts) {
        part.line.tokens = [...part.before, createSpace(width - getText(part.before).length + 1), part.sign];
        if (part.after.length > 0) { part.line.tokens.push(createSpace(1), ...part.after); }
    }
}

/**
 * @brief Checks if a line ends with a comment after code (e.g. "clk : in std_logic; -- clock")
 */
function hasTrailingComment(line: vhdlLine): boolean {
    const tokens: vhdlToken[] = trimTokens(line.tokens);
    const last: vhdlToken | undefined = tokens[tokens.length - 1];

    return last !== undefined && last.kind === 'comment' && last.text.startsWith('--') && tokens.slice(0, -1).some(token => token.kind !== 'space' && token.kind !== 'comment');
}

/**
 * @brief Groups the lines whose comments at the end are aligned with each other, like the archived VHDL Formatter does: A group
 * consists of consecutive lines with the same indentation that end with a comment. Every other line ends the group, in global mode
 * lines containing only a comment and blank lines don't end the group.
 *
 * @returns The groups (indices of the lines)
 */
function getCommentGroups(lines: vhdlLine[], start: number, end: number, mode: alignModeOption): number[][] {
    const groups: number[][] = [];
    let group: number[] = [];

    for (let index = start; index < end; index++) {
        const line: vhdlLine = lines[index];
        if (mode === 'Global' && (isBlankLine(line) || isCommentLine(line))) { continue; }

        if (hasTrailingComment(line) && (group.length === 0 || lines[group[0]].indent === line.indent)) {
            group.push(index);
            continue;
        }

        if (group.length > 0) { groups.push(group); }
        group = hasTrailingComment(line) ? [index] : [];
    }

    if (group.length > 0) { groups.push(group); }
    return groups;
}

/**
 * @brief Aligns the comments at the end of a group of lines: every comment starts one space after the longest code of the group
 */
function alignComments(lines: vhdlLine[], group: number[]): void {
    const parts: { line: vhdlLine; code: vhdlToken[]; comment: vhdlToken }[] = group.map(index => {
        const tokens: vhdlToken[] = trimTokens(lines[index].tokens);
        return { line: lines[index], code: trimTokens(tokens.slice(0, -1)), comment: tokens[tokens.length - 1] };
    });

    const width: number = Math.max(...parts.map(part => getText(part.code).length));

    for (const part of parts) {
        part.line.tokens = [...part.code, createSpace(width - getText(part.code).length + 1), part.comment];
    }
}

/**
 * @brief Finds the port, generic and parameter lists formatted by VHDL_lang: The opening line ends with "port (", "generic (",
 * "function <name>(" or "procedure <name>(", every declaration has its own line and the list ends with a line starting with ")".
 */
function findRegions(lines: vhdlLine[]): region[] {
    const regions: region[] = [];

    for (let index = 0; index < lines.length; index++) {
        const line: vhdlLine = lines[index];
        const lastToken: vhdlToken | undefined = line.tokens[line.tokens.length - 1];
        if (lastToken === undefined || lastToken.kind !== 'delimiter' || lastToken.text !== '(') { continue; }

        const code: string[] = getCodeTokens(line).map(token => token.text.toLowerCase());
        const keyword: string = code[code.length - 2] ?? '';
        let kind: regionKind | undefined = undefined;

        if (keyword === 'port' || keyword === 'generic') { kind = keyword; }
        else if (code[code.length - 3] === 'function' || code[code.length - 3] === 'procedure') { kind = code[code.length - 3] as regionKind; }

        if (kind === undefined) { continue; }

        // The list ends where the opening parenthesis is closed
        let depth: number = 1;

        for (let closeIndex = index + 1; closeIndex < lines.length && depth > 0; closeIndex++) {
            for (const token of lines[closeIndex].tokens) {
                if (token.kind === 'delimiter' && token.text === '(') { depth++; }
                if (token.kind === 'delimiter' && token.text === ')') { depth--; }
                if (depth === 0) { break; }
            }

            if (depth === 0) { regions.push({ kind: kind, open: index, close: closeIndex }); }
        }
    }

    return regions;
}

/**
 * @brief Gets the keyword of a line opening a port or generic list, VHDL_lang ends these lines with "port (", "generic (",
 * "port map (" or "generic map ("
 *
 * @returns "port", "generic" or undefined if the line doesn't open a port or generic list
 */
function getListKeyword(line: vhdlLine): 'port' | 'generic' | undefined {
    const lastToken: vhdlToken | undefined = line.tokens[line.tokens.length - 1];
    if (lastToken === undefined || lastToken.kind !== 'delimiter' || lastToken.text !== '(') { return undefined; }

    const code: string[] = getCodeTokens(line).map(token => token.text.toLowerCase());
    const keyword: string | undefined = code[code.length - 2] === 'map' ? code[code.length - 3] : code[code.length - 2];

    return keyword === 'port' || keyword === 'generic' ? keyword : undefined;
}

/**
 * @brief Writes the opening parenthesis of a port or generic list on its own line below the keyword ("port" and "(" in two lines),
 * like the archived VHDL Formatter with the option "NewLine"
 *
 * @param lines All lines, a line is inserted after the line
 * @param index Index of the line ending with "port (", "generic (", "port map (" or "generic map ("
 */
function moveParenthesisToNewLine(lines: vhdlLine[], index: number): void {
    const line: vhdlLine = lines[index];
    const parenthesis: vhdlToken = line.tokens[line.tokens.length - 1];

    line.tokens = trimTokens(line.tokens.slice(0, -1));
    lines.splice(index + 1, 0, { indent: line.indent, tokens: [parenthesis], newline: line.newline });
}

/**
 * @brief Finds the outermost opening parenthesis of a line that isn't closed in the line
 *
 * @returns The index of the token or -1 if all parentheses of the line are closed
 */
function findUnclosedParenthesis(tokens: vhdlToken[]): number {
    const open: number[] = [];

    tokens.forEach((token, index) => {
        if (token.kind !== 'delimiter') { return; }

        if (token.text === '(') { open.push(index); }
        else if (token.text === ')') { open.pop(); }
    });

    return open.length > 0 ? open[0] : -1;
}

/**
 * @brief Writes a list in parentheses spanning multiple lines on its own lines. VHDL_lang writes aggregates (and calls) on one line,
 * if they contain comments it continues them in the next lines without indentation, e.g. 'x := ("01", -- a' and '"10"); -- b'.
 * Afterwards the line ends with "(", the lines of the list are indented by one level and ")" starts a line with the indentation of
 * the first line. A comment at the end of the closing line belongs to the last element. Nested lists are formatted by the following
 * calls (for the following lines).
 *
 * @param lines All lines, lines are inserted after the line
 * @param index Index of the line that may open a list
 */
function breakParentheses(lines: vhdlLine[], index: number): void {
    const line: vhdlLine = lines[index];
    const openIndex: number = findUnclosedParenthesis(line.tokens);
    if (openIndex < 0) { return; }

    // Lists already starting in the next line (e.g. "port map (") stay unchanged
    const first: vhdlToken[] = trimTokens(line.tokens.slice(openIndex + 1));
    if (!first.some(token => token.kind !== 'space' && token.kind !== 'comment')) { return; }

    // The closing parenthesis, nested lists of the first line may be closed in the following lines as well
    let depth: number = 0;
    let closeLine: number = -1;
    let closeToken: number = -1;

    for (let lineIndex = index; lineIndex < lines.length && closeLine < 0; lineIndex++) {
        const tokens: vhdlToken[] = lines[lineIndex].tokens;

        for (let tokenIndex = lineIndex === index ? openIndex : 0; tokenIndex < tokens.length; tokenIndex++) {
            const token: vhdlToken = tokens[tokenIndex];
            if (token.kind !== 'delimiter') { continue; }

            if (token.text === '(') { depth++; }
            else if (token.text === ')' && --depth === 0) {
                closeLine = lineIndex;
                closeToken = tokenIndex;
                break;
            }
        }
    }

    if (closeLine < 0) { return; }

    const indent: string = line.indent + INDENT;
    const close: vhdlLine = lines[closeLine];
    const last: vhdlToken[] = trimTokens(close.tokens.slice(0, closeToken));
    let lastListLine: number = closeLine - 1;

    if (last.some(token => token.kind !== 'space' && token.kind !== 'comment')) {
        let rest: vhdlToken[] = trimTokens(close.tokens.slice(closeToken));
        const comment: vhdlToken = rest[rest.length - 1];

        if (comment.kind === 'comment' && comment.text.startsWith('--')) {
            last.push(createSpace(1), comment);
            rest = trimTokens(rest.slice(0, -1));
        }

        close.tokens = last;
        lines.splice(closeLine + 1, 0, { indent: line.indent, tokens: rest, newline: close.newline });
        lastListLine = closeLine;
    }
    else {
        close.indent = line.indent;
    }

    // Lines indented deeper than the first line keep their additional indentation
    for (let lineIndex = index + 1; lineIndex <= lastListLine; lineIndex++) {
        const listLine: vhdlLine = lines[lineIndex];
        if (!isBlankLine(listLine)) { listLine.indent = listLine.indent.length > line.indent.length ? INDENT + listLine.indent : indent; }
    }

    line.tokens = trimTokens(line.tokens.slice(0, openIndex + 1));
    lines.splice(index + 1, 0, { indent: indent, tokens: first, newline: line.newline });
}

/**
 * @brief Applies the formatter options to source code formatted by VHDL_lang
 *
 * @param source The source code before formatting, needed to keep the case of keywords (DefaultCase)
 * @param formatted The source code formatted by VHDL_lang
 * @param options The formatter options
 *
 * @returns The formatted source code
 */
export function applyFormatterOptions(source: string, formatted: string, options: formatterOptions): string {
    const tokens: vhdlToken[] = tokenize(formatted);

    // VHDL_lang writes keywords in lower case, for KeepCase the case of the source code is restored
    if (options.keywordCase === 'KeepCase') { restoreCase(tokenize(source), tokens); }

    changeCase(tokens, RESERVED_WORDS, options.keywordCase);
    changeCase(tokens, TYPE_NAMES, options.typeNameCase);

    const lines: vhdlLine[] = splitLines(tokens);

    // Before aligning, so the elements of the lists are aligned as well
    if (options.newLineAggregate) {
        for (let index = 0; index < lines.length; index++) { breakParentheses(lines, index); }
    }

    const regions: region[] = findRegions(lines);

    const isAlignedRegion = (listRegion: region): boolean => (listRegion.kind === 'port' && options.alignPort)
        || (listRegion.kind === 'generic' && options.alignGeneric)
        || (listRegion.kind === 'function' && options.alignFunction)
        || (listRegion.kind === 'procedure' && options.alignProcedure);

    for (const signText of [':', ':='] as sign[]) {
        for (const listRegion of regions.filter(isAlignedRegion)) {
            for (const group of getAlignGroups(lines, listRegion.open + 1, listRegion.close + 1, line => canAlignInRegion(line, signText), options.alignMode)) {
                alignSign(lines, group, signText);
            }
        }
    }

    if (options.alignAll) {
        for (const signText of [':', ':=', '<=', '=>'] as sign[]) {
            for (const group of getAlignGroups(lines, 0, lines.length, line => canAlignInFile(line, signText), options.alignMode)) {
                alignSign(lines, group, signText);
            }
        }
    }

    // Comments at the end of the lines are aligned where the signs are aligned, after the signs changed the length of the code
    for (const listRegion of regions.filter(isAlignedRegion)) {
        for (const group of getCommentGroups(lines, listRegion.open + 1, listRegion.close + 1, options.alignMode)) {
            alignComments(lines, group);
        }
    }

    if (options.alignAll) {
        for (const group of getCommentGroups(lines, 0, lines.length, options.alignMode)) {
            alignComments(lines, group);
        }
    }

    // Lines are inserted, so the lines are processed from the end of the file
    for (let index = lines.length - 1; index >= 0; index--) {
        const keyword: 'port' | 'generic' | undefined = getListKeyword(lines[index]);

        if ((keyword === 'port' && options.newLinePort === 'NewLine') || (keyword === 'generic' && options.newLineGeneric === 'NewLine')) {
            moveParenthesisToNewLine(lines, index);
        }
    }

    let result: string = joinLines(lines);

    if (options.insertFinalNewline && result.length > 0 && !result.endsWith('\n')) {
        result += result.includes('\r\n') ? '\r\n' : '\n';
    }

    return result;
}
