import * as path from 'path';
import * as fs from 'fs';

/*
 * Functions to analyse VHDL and Verilog source files. This file must not import vscode, so it can be tested
 * without a running instance of vs code.
 */

export const ENTITY_BLOCK_FORMAT: RegExp = /entity\s+(\w+)\s+is\s+([\s\S]*?)\s+end(?:\s+entity)?(?:\s+\1)?\s*;/i;
const VHDL_ENTITY_DECLARATION: RegExp = /\bentity\s+(\w+)\s+is\b/gi;
const VERILOG_MODULE_DECLARATION: RegExp = /\bmodule\s+(\w+)/g;
const TESTBENCH_NAME_FORMAT: RegExp = /(^tb_|_tb$|^tb$|_tb_|^testbench_|_testbench$)/i;

export const VHDL_FILE_EXTENSIONS: string[] = ['.vhd', '.vhdl'];
export const VERILOG_FILE_EXTENSIONS: string[] = ['.v', '.sv'];

/**
 * @brief Removes all comments from VHDL or Verilog source code
 *
 * @param content The source code
 * @param isVhdl True if the source code is VHDL, else Verilog
 *
 * @returns The source code without comments
 */
export function removeComments(content: string, isVhdl: boolean): string {
    if (isVhdl) {
        return content.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--.*$/gm, '');
    }

    return content.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/.*$/gm, '');
}

/**
 * @brief Extracts the names of all design units (VHDL entities or Verilog modules) of a source file
 *
 * @param filePath Path to the VHDL or Verilog file
 *
 * @returns Array of all design unit names, empty if the file can't be read
 */
export function extractDesignUnitNames(filePath: string): string[] {
    const extension: string = path.extname(filePath).toLowerCase();
    const isVhdl: boolean = VHDL_FILE_EXTENSIONS.includes(extension);

    if (!isVhdl && !VERILOG_FILE_EXTENSIONS.includes(extension)) { return []; }

    let fileContent: string;

    try {
        fileContent = removeComments(fs.readFileSync(filePath, 'utf-8'), isVhdl);
    }
    catch {
        return [];
    }

    const names: string[] = [];
    const declarationFormat: RegExp = isVhdl ? VHDL_ENTITY_DECLARATION : VERILOG_MODULE_DECLARATION;

    for (const match of fileContent.matchAll(declarationFormat)) {
        if (!names.includes(match[1])) {
            names.push(match[1]);
        }
    }

    return names;
}

/**
 * @brief Checks if a source file is a testbench. Testbenches are detected by their name (e.g. "tb_counter" or "counter_tb")
 * or by an entity/module without ports.
 *
 * @param filePath Path to the VHDL or Verilog file
 *
 * @returns True if the file contains a testbench
 */
export function isTestbenchFile(filePath: string): boolean {
    const extension: string = path.extname(filePath).toLowerCase();

    if (!VHDL_FILE_EXTENSIONS.includes(extension) && !VERILOG_FILE_EXTENSIONS.includes(extension)) { return false; }
    if (TESTBENCH_NAME_FORMAT.test(path.basename(filePath, path.extname(filePath)))) { return true; }

    let fileContent: string;

    try {
        fileContent = fs.readFileSync(filePath, 'utf-8');
    }
    catch {
        return false;
    }

    if (VHDL_FILE_EXTENSIONS.includes(extension)) {
        // Everything between "entity <name> is" and the next "end" is the entity declaration
        const entityDeclaration: RegExpMatchArray | null = removeComments(fileContent, true).match(/\bentity\s+\w+\s+is\b([\s\S]*?)\bend\b/i);
        return entityDeclaration !== null && !/\bport\s*\(/i.test(entityDeclaration[1]);
    }

    return /\bmodule\s+\w+\s*(\(\s*\))?\s*;/.test(removeComments(fileContent, false));
}
