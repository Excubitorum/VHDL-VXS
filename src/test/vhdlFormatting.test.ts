import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'fs';
import * as path from 'path';
import * as formatting from '../lib/VhdlFormatting';

const FIXTURES: string = path.join(__dirname, '..', '..', 'test-fixtures', 'formatter');

/**
 * @brief Applies options (based on the default options) to the code, the code is used as source and as output of VHDL_lang
 */
function format(code: string, options: Partial<formatting.formatterOptions>, source: string = code): string {
    return formatting.applyFormatterOptions(source, code, { ...formatting.DEFAULT_FORMATTER_OPTIONS, ...options });
}

test('splits vhdl code into tokens without losing text', () => {
    const code: string = 'x <= a\'event and b = \'1\'; -- a \'comment\' "with" IF\r\ny := "IF ""x"" then" & 16#FF# & 1.5e3 & \\Ext Id\\ & x"A5";\n/* block\ncomment */ q <= t\'(\'0\');';
    const tokens: formatting.vhdlToken[] = formatting.tokenize(code);

    assert.equal(tokens.map(token => token.text).join(''), code);

    const kinds = (kind: string): string[] => tokens.filter(token => token.kind === kind).map(token => token.text);

    assert.deepEqual(kinds('character'), ['\'1\'', '\'0\'']);
    assert.deepEqual(kinds('string'), ['"IF ""x"" then"', '"A5"']);
    assert.deepEqual(kinds('comment'), ['-- a \'comment\' "with" IF', '/* block\ncomment */']);
    assert.deepEqual(kinds('number'), ['16#FF#', '1.5e3']);
    assert.deepEqual(kinds('extendedIdentifier'), ['\\Ext Id\\']);
    assert.deepEqual(kinds('newline'), ['\r\n', '\n']);
    assert.ok(kinds('delimiter').includes('<=') && kinds('delimiter').includes(':=') && kinds('delimiter').includes('\''));
});

test('keeps the output of vhdl_lang with the default options', () => {
    const source: string = fs.readFileSync(path.join(FIXTURES, 'counter.vhd'), 'utf8');
    const formatted: string = fs.readFileSync(path.join(FIXTURES, 'counter_vhdl_lang.vhd'), 'utf8');

    assert.equal(formatting.applyFormatterOptions(source, formatted, formatting.DEFAULT_FORMATTER_OPTIONS), formatted);
});

test('formats like the settings of VHDL-QQS issue #65', () => {
    const source: string = fs.readFileSync(path.join(FIXTURES, 'counter.vhd'), 'utf8');
    const formatted: string = fs.readFileSync(path.join(FIXTURES, 'counter_vhdl_lang.vhd'), 'utf8');
    const expected: string = fs.readFileSync(path.join(FIXTURES, 'counter_issue65.vhd'), 'utf8');

    const result: string = formatting.applyFormatterOptions(source, formatted, {
        ...formatting.DEFAULT_FORMATTER_OPTIONS,
        alignAll: true,
        alignFunction: true,
        alignGeneric: true,
        alignProcedure: true,
        keywordCase: 'DefaultCase',
        typeNameCase: 'LowerCase',
        insertFinalNewline: true,
        newLinePort: 'NoNewLine'
    });

    assert.equal(result, expected);
});

test('changes the case of keywords, but not of strings, comments and other words', () => {
    const code: string = 'signal s: std_logic := \'0\'; -- if then\nassert x = "end if" report "is" severity error;\n';

    assert.equal(format(code, { keywordCase: 'UpperCase' }), 'SIGNAL s: std_logic := \'0\'; -- if then\nASSERT x = "end if" REPORT "is" SEVERITY error;\n');
    assert.equal(format('ENTITY E IS\nEND ENTITY;\n', { keywordCase: 'LowerCase' }), 'entity E is\nend entity;\n');

    // DefaultCase writes the first letter in upper case, like the archived VHDL Formatter
    assert.equal(format('entity E IS\n    port (a: in std_logic_vector(1 DOWNTO 0));\nEND entity;\n', { keywordCase: 'DefaultCase' }), 'Entity E Is\n    Port (a: In std_logic_vector(1 Downto 0));\nEnd Entity;\n');
});

test('keeps the case of keywords of the source code', () => {
    const source: string = 'ENTITY Top IS PORT (A : IN Std_Logic); END Top;';
    const formatted: string = 'entity Top is\n    port (\n        A: in Std_Logic\n    );\nend Top;\n';

    assert.equal(format(formatted, { keywordCase: 'KeepCase' }, source), 'ENTITY Top IS\n    PORT (\n        A: IN Std_Logic\n    );\nEND Top;\n');

    // If VHDL_lang added or removed words, the case of the source code can't be restored
    assert.equal(format(formatted, { keywordCase: 'KeepCase' }, 'ENTITY Top IS END;'), formatted);
});

test('changes the case of standard type names', () => {
    const code: string = 'signal a: STD_LOGIC_vector(3 downto 0);\nsignal b: Unsigned(3 downto 0);\nsignal c: my_type;\n';

    assert.equal(format(code, { typeNameCase: 'LowerCase' }), 'signal a: std_logic_vector(3 downto 0);\nsignal b: unsigned(3 downto 0);\nsignal c: my_type;\n');
    assert.equal(format(code, { typeNameCase: 'UpperCase' }), 'signal a: STD_LOGIC_VECTOR(3 downto 0);\nsignal b: UNSIGNED(3 downto 0);\nsignal c: my_type;\n');
    assert.equal(format(code, { typeNameCase: 'DefaultCase' }), 'signal a: Std_logic_vector(3 downto 0);\nsignal b: Unsigned(3 downto 0);\nsignal c: my_type;\n');
    assert.equal(format(code, { typeNameCase: 'KeepCase' }), code);
});

const PORTS: string = [
    'entity e is',
    '    generic (',
    '        WIDTH: natural := 8',
    '    );',
    '    port (',
    '        clk: in std_logic;',
    '        -- data',
    '        data_out: out std_logic_vector(WIDTH - 1 downto 0);',
    '        valid: inout std_logic',
    '    );',
    'end entity;',
    ''
].join('\n');

test('aligns ports locally and globally, but not the modes (like the archived VHDL Formatter)', () => {
    assert.equal(format(PORTS, { alignPort: true }), [
        'entity e is',
        '    generic (',
        '        WIDTH: natural := 8',
        '    );',
        '    port (',
        '        clk : in std_logic;',
        '        -- data',
        '        data_out : out std_logic_vector(WIDTH - 1 downto 0);',
        '        valid    : inout std_logic',
        '    );',
        'end entity;',
        ''
    ].join('\n'));

    assert.equal(format(PORTS, { alignPort: true, alignMode: 'Global' }), [
        'entity e is',
        '    generic (',
        '        WIDTH: natural := 8',
        '    );',
        '    port (',
        '        clk      : in std_logic;',
        '        -- data',
        '        data_out : out std_logic_vector(WIDTH - 1 downto 0);',
        '        valid    : inout std_logic',
        '    );',
        'end entity;',
        ''
    ].join('\n'));
});

test('writes the parenthesis of port and generic lists on its own line with NewLine', () => {
    assert.equal(format(PORTS, { newLinePort: 'NewLine', newLineGeneric: 'NewLine' }), [
        'entity e is',
        '    generic',
        '    (',
        '        WIDTH: natural := 8',
        '    );',
        '    port',
        '    (',
        '        clk: in std_logic;',
        '        -- data',
        '        data_out: out std_logic_vector(WIDTH - 1 downto 0);',
        '        valid: inout std_logic',
        '    );',
        'end entity;',
        ''
    ].join('\n'));

    // The setting of the ports is also used for port maps
    assert.equal(format('u: entity work.x\n    port map (\n        a => b\n    );\n', { newLinePort: 'NewLine' }), 'u: entity work.x\n    port map\n    (\n        a => b\n    );\n');

    // NoNewLine and None keep "port (" of VHDL_lang
    assert.equal(format(PORTS, { newLinePort: 'NoNewLine', newLineGeneric: 'None' }), PORTS);
});

const COMMENTS: string = [
    'entity e is',
    '    port (',
    '        clk: in std_logic; -- clock',
    '        reset_n: in std_logic;',
    '        data_in: in std_logic_vector(7 downto 0); -- data',
    '        -- outputs',
    '        valid: out std_logic; -- valid flag',
    '        q: out std_logic -- result',
    '    );',
    'end entity;',
    'architecture rtl of e is',
    '    signal a: std_logic; -- a',
    '    signal long_name: std_logic; -- long',
    'begin',
    '    a <= clk; -- copy',
    '    long_name <= a; -- second',
    'end architecture;',
    ''
].join('\n');

test('aligns the comments at the end of aligned lines (like the archived VHDL Formatter)', () => {
    // Local: consecutive lines ending with a comment, every other line ends the group
    assert.equal(format(COMMENTS, { alignAll: true }), [
        'entity e is',
        '    port (',
        '        clk     : in std_logic; -- clock',
        '        reset_n : in std_logic;',
        '        data_in : in std_logic_vector(7 downto 0); -- data',
        '        -- outputs',
        '        valid : out std_logic; -- valid flag',
        '        q     : out std_logic  -- result',
        '    );',
        'end entity;',
        'architecture rtl of e is',
        '    signal a         : std_logic; -- a',
        '    signal long_name : std_logic; -- long',
        'begin',
        '    a         <= clk; -- copy',
        '    long_name <= a;   -- second',
        'end architecture;',
        ''
    ].join('\n'));

    // Global: lines with only a comment don't end the group, lines without a comment at the end do
    assert.match(format(COMMENTS, { alignAll: true, alignMode: 'Global' }), / {8}clk {5}: in std_logic; -- clock\n {8}reset_n : in std_logic;\n {8}data_in : in std_logic_vector\(7 downto 0\); -- data\n {8}-- outputs\n {8}valid {3}: out std_logic; {19}-- valid flag\n {8}q {7}: out std_logic {20}-- result\n/);

    // Only the comments of aligned regions are aligned, without alignment nothing is changed
    const portsOnly: string = format(COMMENTS, { alignPort: true });
    assert.match(portsOnly, / {8}q {5}: out std_logic {2}-- result\n/);
    assert.match(portsOnly, / {4}signal a: std_logic; -- a\n {4}signal long_name: std_logic; -- long\n/);
    assert.equal(format(COMMENTS, {}), COMMENTS);
});

test('aligns declarations, assignments and associations in the whole file', () => {
    const code: string = [
        'architecture rtl of e is',
        '    signal counter: unsigned(7 downto 0) := (others => \'0\');',
        '    signal done: boolean := false;',
        'begin',
        '    if a <= b then',
        '        counter <= counter + 1;',
        '        done <= true;',
        '    end if;',
        '    u: entity work.x',
        '        port map (',
        '            clk => clk,',
        '            data_valid => done',
        '        );',
        'end architecture;',
        ''
    ].join('\n');

    assert.equal(format(code, { alignAll: true }), [
        'architecture rtl of e is',
        '    signal counter : unsigned(7 downto 0) := (others => \'0\');',
        '    signal done    : boolean              := false;',
        'begin',
        '    if a <= b then',
        '        counter <= counter + 1;',
        '        done    <= true;',
        '    end if;',
        '    u : entity work.x',
        '        port map (',
        '            clk        => clk,',
        '            data_valid => done',
        '        );',
        'end architecture;',
        ''
    ].join('\n'));
});

test('aligns lines of the same block across deeper blocks in global mode', () => {
    const code: string = 'a <= b;\nprocess\nbegin\n    xyz <= 1;\nend process;\nlong_name <= c;\n';

    assert.equal(format(code, { alignAll: true, alignMode: 'Global' }), 'a         <= b;\nprocess\nbegin\n    xyz <= 1;\nend process;\nlong_name <= c;\n');
    assert.equal(format(code, { alignAll: true, alignMode: 'Local' }), code);
});

test('aligns the parameters of functions and procedures', () => {
    const code: string = [
        'function f(',
        '    value: unsigned;',
        '    step_size: natural',
        ') return unsigned;',
        'procedure p(',
        '    signal s: in std_logic;',
        '    variable result: out boolean',
        ');',
        ''
    ].join('\n');

    assert.equal(format(code, { alignFunction: true }), code.replace('value: unsigned', 'value     : unsigned').replace('step_size: natural', 'step_size : natural'));
    assert.equal(format(code, { alignProcedure: true }), code.replace('signal s: in std_logic', 'signal s        : in std_logic').replace('variable result: out boolean', 'variable result : out boolean'));
});

test('inserts a final new line only if it is missing', () => {
    assert.equal(format('end;', { insertFinalNewline: true }), 'end;\n');
    assert.equal(format('end;\n', { insertFinalNewline: true }), 'end;\n');
    assert.equal(format('a;\r\nend;', { insertFinalNewline: true }), 'a;\r\nend;\r\n');
    assert.equal(format('end;', { insertFinalNewline: false }), 'end;');
});

test('writes lists in parentheses spanning multiple lines on their own lines', () => {
    const code: string = [
        'package p is',
        '    constant i2c_data: rom := ("0001111000000000", -- R15 Reset Chip',
        '    "0000100000010000", -- R4  DAC Sel',
        '    "0000101000000000"); -- R5  DAC Mute of',
        '    constant n: rom2 := ((1, 2), -- inner',
        '    (3, -- x',
        '    4));',
        '    constant short: rom := ("01", "10");',
        'end package;',
        ''
    ].join('\n');

    const expected: string = [
        'package p is',
        '    constant i2c_data: rom := (',
        '        "0001111000000000", -- R15 Reset Chip',
        '        "0000100000010000", -- R4  DAC Sel',
        '        "0000101000000000" -- R5  DAC Mute of',
        '    );',
        '    constant n: rom2 := (',
        '        (1, 2), -- inner',
        '        (',
        '            3, -- x',
        '            4',
        '        )',
        '    );',
        '    constant short: rom := ("01", "10");',
        'end package;',
        ''
    ].join('\n');

    assert.equal(format(code, { newLineAggregate: true }), expected);
    assert.equal(format(code, { newLineAggregate: false }), code);

    // Lists already formatted on their own lines (e.g. port maps) stay unchanged
    const portMap: string = 'u: entity work.x\n    port map (\n        a => b, -- c\n        c => d\n    );\n';
    assert.equal(format(portMap, { newLineAggregate: true }), portMap);
});
