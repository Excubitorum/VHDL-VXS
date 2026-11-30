# VHDL-VXS (VHDL-Vivado XSim Simulate)

VS Code extension for AMD Vivado projects: compile, program and simulate your FPGA designs and generate testbenches for VHDL entities, without using Vivado as your text editor.

VHDL-VXS is a port of [VHDL-QQS](https://github.com/BakxY/VHDL-QQS) by BakxY from Intel Quartus/Questa to AMD Vivado/XSim. Buttons, commands and settings keep the names, icons and positions of VHDL-QQS, with Quartus replaced by Vivado and Questa replaced by the Vivado simulator (XSim). If you know VHDL-QQS, you already know VHDL-VXS.

## Table of Contents

- [TL;DR – quick and dirty start](#tldr--quick-and-dirty-start)
- [Features](#features)
- [Installation](#installation)
- [Initial setup](#initial-setup)
- [Project setup](#project-setup)
- [Differences to VHDL-QQS](#differences-to-vhdl-qqs)
- [How it works](#how-it-works)
- [Usage](#usage)
- [Supported Vivado versions](#supported-vivado-versions)
- [License](#license)

## TL;DR – quick and dirty start

1. Open the folder of a project created with Vivado (`.xpr`) in VS Code.
2. Select the Vivado project with the `Vivado: None` button at the bottom left of the status bar.
3. Write a new VHDL file.
4. Right-click the file in the explorer → "VHDL-VXS: Add File to Project".
5. Set it as top level entity with the `Top Level: ...` button in the status bar.
6. Click the analysis button (check icon) in the status bar to analyse and elaborate the design.
7. Click the programmer button (flame icon) and program the FPGA (if the bitstream is missing or outdated, you are asked to compile first).
8. Optional: Right-click a testbench VHDL file → "VHDL-VXS: Add File to Simulation Sources" (testbenches named `*_tb`/`tb_*` are added there automatically in step 4).
9. Select the testbench with the `XSim: None` button in the status bar.
10. Start the simulation with the run tests button (beaker icon).
11. Open the waveform `<project>.sim/<testbench>.vcd` with [VaporView](https://marketplace.visualstudio.com/items?itemName=lramseyer.vaporview) or [Surfer](https://marketplace.visualstudio.com/items?itemName=surfer-project.surfer).

## Features

* **Vivado Project Compilation:** Run synthesis, implementation and bitstream generation of your Vivado project from VS Code. The log of the Vivado runs is shown live in the terminal, errors are listed again at the end together with the timing summary.
* **Analysis and Elaboration:** Check your design quickly with the RTL elaboration of Vivado.
* **Programming:** Program the connected FPGA directly from VS Code, or open the Vivado Hardware Manager with the bitstream already selected.
* **RTL Viewer:** Open the schematic of the elaborated design in Vivado.
* **Messages:** The messages of Vivado (elaboration, synthesis, every step of the implementation, simulation) in the Vivado Project Explorer, grouped and filtered like in the messages window of the Vivado GUI, with links to the files and lines of the messages.
* **XSim Simulation:** Run your testbenches with the Vivado simulator. Vivado is only started if the project changed, otherwise the changed files are compiled incrementally and the simulation starts within seconds. Failed assertions (`severity error`/`failure`) are summarized at the end. Every simulation writes a VCD file, which can be opened with waveform viewers like GTKWave or Surfer.
* **Project Configuration within VS Code:** Change the top level entity, the device (family and part), the board and the VHDL/Verilog version of your project.
* **Manage Project Files:** Add and remove files from the explorer, the editor or the Vivado Project Explorer. Constraints (`.xdc`) are added to the constraint set and testbenches to the simulation set automatically, other simulation files can be added to the simulation set explicitly.
* **Automated Testbench Generation:** Generate a testbench template for any VHDL entity.
* **Entity Templates and Components:** Create new entities from a template and insert component declarations with instances of existing entities.
* **Formatting Source Files:** Format your VHDL code using [VHDL_lang](https://github.com/VHDL-LS/rust_hdl), with options for alignment, the case of keywords and type names and line breaks.
* **Stutter Mode (Optional):** Emacs-like shortcuts (`,,` → `<=`, `..` → `=>`, `::` → `:=`).

## Installation

This extension requires VS Code and AMD Vivado (the free Vivado ML Standard edition is sufficient). It is also recommended to use the [VHDL LS](https://github.com/VHDL-LS/rust_hdl_vscode) extension for code completion and language support.

### Install from the marketplace
Search for "VHDL-VXS" in the extensions view of VS Code, or run `code --install-extension excubitor.vhdl-vxs`. The extension is published in the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=excubitor.vhdl-vxs) and on [Open VSX](https://open-vsx.org/extension/excubitor/vhdl-vxs) (VSCodium and other editors based on VS Code).

### Install the packaged extension
1. Build the package (see below) or use an existing `vhdl-vxs-<version>.vsix`.
2. Run `code --install-extension vhdl-vxs-<version>.vsix` or use "Extensions: Install from VSIX..." in the command palette.

### Updates
Installations from the marketplace are updated by VS Code like any other extension. To get updates automatically, install the extension from the marketplace.

### Build the extension from source
1. Prerequisites: Node.js and npm.
2. Open the project folder in VS Code and run `npm install`.
3. Press F5 to compile and run the extension in debug mode.
4. Run `npm run package` to create the `.vsix` package.
5. Run `npm test` to execute the unit tests.

Every push to `master` publishes a new version: `.forgejo/workflows/release.yml` creates a release with the `.vsix` (the release notes are the section of the version in `CHANGELOG.md`), `.github/workflows/publish.yml` publishes it to the Visual Studio Marketplace and to Open VSX.

* If the push sets a new `version` in `package.json`, that version is published with its section in `CHANGELOG.md` written by hand.
* Otherwise `scripts/next-version.mjs` increments the version: the minor version if a commit subject starts with `feat:`, else the patch version. It adds a section to `CHANGELOG.md` with the commit subjects and the updated dependencies, and `release.yml` commits it to `master` (pull before your next push). `node scripts/next-version.mjs --dry-run` shows the version your next push would publish.

Dependencies are kept up to date by Renovate (`renovate.json`): once a week, updates without a new major version are merged automatically after the checks of `.forgejo/workflows/ci.yml` passed. A merge of Renovate is published as a new patch version only if it changes the bundled extension (not e.g. for updates of linters, types or the CI).

## Initial setup

Open the settings (Ctrl + ,) and search for "VHDL-VXS":

| Setting | Default | Description |
| --- | --- | --- |
| `vhdl-vxs.vivadoBinPath` | `C:\AMD\Vivado\2026.1\Vivado\bin` | Path to the `bin` folder of your Vivado installation. The installation folder (e.g. `C:\AMD\Vivado\2026.1`) or the folder containing all versions (e.g. `C:\AMD\Vivado`, the newest version is used) can also be set. |
| `vhdl-vxs.tomlPath` | `vhdl_ls.toml` | Name of the toml file of VHDL LS (relative to the workspace). |
| `vhdl-vxs.xsimFeatureFlag` | `true` | Enable the XSim integration (status bar items for testbench, test script and running tests). |
| `vhdl-vxs.xsimRunTime` | `all` | Simulation time if no test script is selected, e.g. `all`, `10 us` or `500 ns`. |
| `vhdl-vxs.programmerMode` | `direct` | `direct`: program the FPGA from the terminal. `gui`: open the Vivado Hardware Manager with the bitstream selected. |
| `vhdl-vxs.vivadoJobs` | `4` | Number of parallel jobs of the Vivado runs. |
| `vhdl-vxs.stutterModeFeatureFlag` | `false` | Enable the stutter mode (requires restart). |
| `vhdl-vxs.formatter.*` | output of VHDL_lang | Options of the formatter, see [7. Use the formatter](#7-use-the-formatter). |

> [!NOTE]
> To keep the status bar clean, VHDL-VXS shows no buttons in workspaces without a Vivado project (`.xpr` file) and only the project button (`Vivado: None`) until a project is selected. All other buttons appear after a project was selected. So VHDL-VXS can be installed together with VHDL-QQS; if both extensions are active in the same workspace, disable the extension you don't need for this workspace in the extensions view ("Disable (Workspace)").

## Project setup

VHDL-VXS works with Vivado projects (`.xpr`). Create your project once in Vivado (or open an existing one), afterwards you can work completely in VS Code.

**Example Project Structure:**

```
MyProject/
├── vhdl_ls.toml
├── vivado/
│   └── MyProject.xpr
├── constr/
│   └── pins.xdc
├── sim/
│   └── tb_top_level.vhd
└── source/
    ├── top_level.vhd
    └── submodule.vhd
```

The `vhdl_ls.toml` file is used by VHDL LS and by the commands "Change top level entity" and "Generate testbench by menu selection" to find all entities. If no toml file exists, the top level is selected from the design sources of the Vivado project.

```toml
[libraries]
lib.files = [
    "source/**/*.vhd",
    "sim/**/*.vhd"
]
```

> [!IMPORTANT]
> Vivado on Windows only supports paths with up to 260 characters. Keep your project in a folder with a short path (Vivado warns if the project path has more than 80 characters), otherwise runs can fail with errors like `cannot access rtd files`.

## Differences to VHDL-QQS

| VHDL-QQS (Quartus/Questa) | VHDL-VXS (Vivado/XSim) |
| --- | --- |
| `Quartus: <project>` (`.qsf`) | `Vivado: <project>` (`.xpr`) |
| Compile (`execute_flow -compile`) | Synthesis, implementation and bitstream (`launch_runs impl_1 -to_step write_bitstream`) |
| Analyse and elaborate | RTL elaboration (`synth_design -rtl`) |
| Clean output folder (`output_files`, `db`, `incremental_db`) | Clean output folder (`<project>.runs`, `.cache`, `.sim`, `.Xil`, Vivado logs). Sources (`.srcs`), IP outputs (`.gen`) and hardware settings (`.hw`) are kept. |
| Open programmer (Quartus Programmer with `.sof`) | Program the FPGA directly or open the Hardware Manager with the `.bit` file (setting `programmerMode`) |
| Open RTL Viewer (standalone viewer `qnui`) | Schematic of the elaborated design in the Vivado GUI (Vivado has no standalone schematic viewer) |
| `Questa: <project>` (`.mpf`) | `XSim: <testbench>` (testbench of the simulation set) |
| `Test Script: <script>` (`.do`) | `Test Script: <script>` (`.tcl`, executed by XSim, optional) |
| Run Questa tests (`vsim -c -do`) | Run XSim tests (`xvhdl`/`xelab`/`xsim`) |
| Project properties: Family, Device, VHDL Version, Verilog Version | Project properties: Family, Device, Board, VHDL Version, Verilog Version |
| `vhdl-qqs.quartusBinPath` | `vhdl-vxs.vivadoBinPath` |
| `vhdl-qqs.questaFeatureFlag`, `vhdl-qqs.questaBinPath` | `vhdl-vxs.xsimFeatureFlag` (XSim is part of Vivado, no separate path needed) |
| All status bar buttons are always shown (also without project, see VHDL-QQS issue #60) | No buttons in workspaces without Vivado project, only the project selection until a project is selected |
| - | New: `vhdl-vxs.xsimRunTime`, `vhdl-vxs.programmerMode`, `vhdl-vxs.vivadoJobs`, commands "Open active project in Vivado", "Add File to Simulation Sources" and "Create or update .gitignore", VCD file of every simulation, "Messages" view |

In Vivado the VHDL standard is set per file. The property "VHDL Version" shows the standard of all VHDL files of the project and changes it for all files. New files added by the extension get the standard of the existing files.

## How it works

* **Reading project data** (source files, top level, part, board, ...) is done directly from the `.xpr` file. This is instant, so the views are always up to date. They are also refreshed automatically when Vivado changes the project file.
* **Modifying the project** (add/remove files, top level, part, board, file types) is done by Vivado itself in batch mode (`res/project.tcl`), so the project file is always written correctly. Starting Vivado takes about 10 seconds, a progress notification is shown meanwhile.
* **Compilation, analysis and programming** run in the terminal ("Vivado Compilation", "Vivado Programmer"), just like in VHDL-QQS.
* **Simulation:** Vivado generates the simulation scripts of the project once (`launch_simulation -scripts_only`). The extension then runs the compile, elaborate and simulate steps directly in the terminal ("XSim Tests"). Vivado is only started again if the project file or the selected testbench changed. XSim writes all signals of the design to a VCD file (`open_vcd`, `log_vcd`, `close_vcd` around the simulation).
* **Messages:** Vivado writes the messages of every run step into a message database (e.g. `<project>.runs/synth_1/vivado.pb` or `<project>.runs/impl_1/route_design.pb`), which is also read by the messages window of the Vivado GUI. The "Messages" view reads these databases (and the simulation log), so it shows the same messages as Vivado and is updated while Vivado runs. Compilation and analysis write the messages and the log of their Vivado session to `<project>.cache/vhdl_vxs` (options `-messageDb` and `-log`).

## Usage

### 1. Project Management

#### 1.1 Selecting a Vivado Project

* **Step 1: Open the Project Folder:** Open the folder containing your Vivado project (`.xpr`) in VS Code.
* **Step 2: Select Project:** Click the project button (`Vivado: None`) in the status bar or use the "VHDL-VXS: Select vivado project" command.

The selection is stored per workspace.

#### 1.2 Selecting a XSim Testbench and Test Script

* **Testbench:** Click the `XSim: None` button in the status bar or use "VHDL-VXS: Select XSim Testbench". All entities of the simulation sources (and testbenches of the design sources) are listed, testbenches first.
* **Test Script (optional):** Click the `Test Script: None` button or use "VHDL-VXS: Select XSim Test Script Path" to select a tcl script that is executed by XSim instead of `run all` (e.g. `run 10 us` or your own checks). Select "None" to run the simulation for the time set in `vhdl-vxs.xsimRunTime`. The script is executed in the simulation directory of the project (`<project>.sim/sim_1/behav/xsim`). The VCD file is opened before and closed after the script, so the script must not call `open_vcd`/`close_vcd` itself (XSim can only write one VCD file at a time).

#### 1.3 Adding/Removing Files from Project

* **Adding a File:** Right-click on one or multiple VHDL (`.vhd`, `.vhdl`), Verilog (`.v`, `.sv`) or constraint (`.xdc`) files in the VS Code explorer and select "VHDL-VXS: Add File to Project", or use "VHDL-VXS: Add current File to Project" in the editor context menu. The file set is selected automatically:
    * Constraints (`.xdc`) are added to the constraint set (`constrs_1`).
    * Testbenches (name like `tb_*` or `*_tb`, or an entity/module without ports) are added to the simulation set (`sim_1`).
    * All other files are added to the design sources (`sources_1`).
* **Adding Simulation Files:** Files of the design sources are also used by the simulation, so only testbenches and files used only by the simulation (e.g. simulation models or packages of your testbenches) belong into the simulation sources. Testbenches are detected automatically (see above), use "VHDL-VXS: Add File to Simulation Sources" (explorer and editor context menu, command palette) to add any other VHDL or Verilog file to the simulation set. The command also repairs testbenches that ended up in the design sources (e.g. added with the Vivado GUI): after you confirmed it, the file is moved from the design sources to the simulation sources. Copies that Vivado imported into the project ("Copy sources into project") are replaced by the file itself, so your changes are simulated.
* **Removing a File:** Use the context menus or the minus icon in the "Project Source Files" view to select a file to remove. The file is only removed from the project, not deleted.
* **Refreshing Source Files:** Use the refresh icon in the "Project Source Files" view. The view is also refreshed automatically when the project file changes (e.g. by Vivado).

#### 1.4 Change Vivado Project Property

Open the Vivado Project Explorer in the activity bar and click on a property in the "Project Properties" view:

* **Family / Device:** Select a family and a part of the installed devices. The installed devices are read from Vivado once and cached.
* **Board:** Select one of the installed boards (or "None"). Changing the board also changes the part.
* **VHDL Version:** Changes the file type of all VHDL files (`VHDL`, `VHDL 2008`, `VHDL 2019`).
* **Verilog Version:** Changes the file type of all Verilog files (`Verilog`, `SystemVerilog`).

#### 1.5 Creating a .gitignore File

Use "VHDL-VXS: Create or update .gitignore for vivado projects" to ignore the files generated by Vivado. Select the groups of entries (generated folders, logs and journals, simulation outputs, bitstreams and output files), all groups are selected by default. The `.gitignore` file is created in the root of the git repository containing the active project (or the workspace folder if there is no git repository). If the file already exists, only the missing entries are appended, your own entries are kept. Sources, constraints, block designs (`.bd`) and IP configurations (`.xci`) aren't ignored, so the project can be recreated from the repository.

### 2. Compilation and Programming

#### 2.1 Compiling a Vivado Project

Use "VHDL-VXS: Compile vivado project" or the compile button (play icon). Synthesis, implementation and bitstream generation run in the terminal "Vivado Compilation" and the log of the runs is shown live. The messages of the runs are shown in the "Messages" view (see 6.4). If the design is already up-to-date, nothing is compiled; clean the project to force a new compilation.

#### 2.2 Analyse and Elaborate a Vivado Project

Use "VHDL-VXS: Analyse and elaborate vivado project" or the analysis button (check icon). The RTL elaboration of Vivado checks your design for errors, which is much faster than a complete compilation. The errors and warnings are listed in the "Messages" view under "Elaborated Design" with links to the lines of your source files.

#### 2.3 Cleaning Compile Files

Use "VHDL-VXS: Clean vivado output folder" or the clean button (trash icon). The run, cache and simulation folders as well as the Vivado logs of the project are deleted, so the "Messages" view is empty afterwards.

#### 2.4 Programming the FPGA

* **Step 1: Compile Project:** Ensure that the project has been compiled (see 2.1). If the bitstream is older than your source files, you are asked to compile again.
* **Step 2: Program:** Use "VHDL-VXS: Open programmer for active project" or the programmer button (flame icon).
    * `vhdl-vxs.programmerMode = direct` (default): The FPGA matching the part of the project is programmed in the terminal "Vivado Programmer".
    * `vhdl-vxs.programmerMode = gui`: The Vivado Hardware Manager is opened with the bitstream selected, click "Program Device" to program the FPGA.

#### 2.5 Opening the RTL Viewer

Use "VHDL-VXS: Open RTL Viewer for active project" or the RTL Viewer button (circuit board icon). Vivado opens the project and the elaborated design of the top level and shows its schematic.

Unlike Quartus, Vivado has no standalone schematic viewer: The schematic is always shown in the Vivado GUI, and the windows of the GUI can't be arranged by scripts. Use the float button in the upper right corner of the "Schematic" window to show it as separate window.

If the top level of the design sources is a testbench (e.g. a testbench was added to the design sources), the schematic shows the testbench instead of your design and a warning is shown. Move the testbench to the simulation sources (see 1.3) or change the top level.

#### 2.6 Changing the Top-Level Entity

Use "VHDL-VXS: Change top level entity for active project" or the top level button in the status bar and select the new top level entity. The entities are read from the files of the toml file (or from the design sources, if there is no toml file). The output files of the old top level are cleaned.

#### 2.7 Opening the Project in Vivado

Use "VHDL-VXS: Open active project in Vivado" to open the project in the Vivado GUI, e.g. to create IP cores or block designs.

### 3. Testbench Generation

* **By menu selection:** Use "VHDL-VXS: Generate testbench by menu selection" and select an entity from the files of the toml file.
* **By selection:** Select the entity name in the editor, right-click and choose "VHDL-VXS: Generate testbench by expression selection".

The testbench is saved next to the entity file as `<entity>_tb.vhd`. You can open it and add it to the simulation sources of the active project directly from the notification.

### 4. Running Tests

* **Step 1: Select Testbench:** Ensure that a testbench is selected (see 1.2).
* **Step 2: Run Tests:** Use "VHDL-VXS: Run XSim Tests" or the run tests button (beaker icon).

The simulation runs in the terminal "XSim Tests". The first run (and every run after the project changed) prepares the simulation with Vivado, which takes a few seconds. Afterwards only changed files are compiled again. Messages of `report` and `assert` statements are shown in the terminal; if errors or failures were reported, they are listed again at the end. The errors of the compilation of the simulation sources and the messages of `report` and `assert` statements are also listed in the "Messages" view under "Simulation".

Every simulation writes the waveform of all signals to the VCD file `<project>.sim/<testbench>.vcd`, next to the folder of the simulation set (`sim_1`). The path is shown at the end of the simulation, open the file with a waveform viewer like [GTKWave](https://gtkwave.sourceforge.net/) or [Surfer](https://surfer-project.org/). The folder `<project>.sim` is generated by Vivado, so "Clean vivado output folder" deletes the VCD file as well. Signals of types that can't be stored in VCD files (e.g. `integer`, `boolean`, enumerations or records) are skipped. If the VCD file of the last run is still opened by a program that locks it, a warning is shown and the simulation runs without writing a new VCD file.

### 5. Manual Activation

The extension is activated automatically. Use "VHDL-VXS: Manually activate extension" to reload the window.

### 6. VHDL-VXS Interface Elements

#### 6.1 Status Bar Buttons

In workspaces containing a Vivado project only the project selection (1) is shown until a project is selected, afterwards all buttons are shown:

1. **Vivado Project Selection:** Select the active Vivado project.
2. **Top Level Selection:** Select the top level entity of the project.
3. **Clean Output Files:** (Trash icon) Cleans the output files of the project.
4. **Compile:** (Play icon) Synthesis, implementation and bitstream generation.
5. **Analysis and Elaboration:** (Check icon) RTL elaboration of the project.
6. **Programmer:** (Flame icon) Programs the FPGA or opens the Hardware Manager.
7. **RTL Viewer:** (Circuit board icon) Opens the schematic of the elaborated design.
8. **XSim Testbench Selection:** Select the testbench to simulate.
9. **XSim Test Script Selection:** Select an optional tcl test script.
10. **Run Tests:** (Beaker icon) Runs the simulation of the selected testbench.

#### 6.2 Context Menus

1. **Generate Testbench:** Available when right-clicking on selected code in an editor.
2. **Add File to Project:** Available when right-clicking on VHDL, Verilog or constraint files in the explorer or editor.
3. **Add File to Simulation Sources:** Available when right-clicking on VHDL or Verilog files in the explorer or editor.
4. **Remove File from Project:** Available when right-clicking on VHDL, Verilog or constraint files in the explorer or editor.

#### 6.3 Vivado Project Explorer View

1. **Project Source Files:** The files of the project grouped by file set. Click on a file to open it. The description shows the file type and if the file contains the top level, was imported into the project, is disabled or isn't used in the hierarchy of the top level.
2. **Remove File Button:** Opens a selection to remove a file from the project.
3. **Refresh Files Button:** Refreshes the views.
4. **Project Properties:** Family, device, board, VHDL and Verilog version of the project. Click on a property to change it.
5. **Messages:** The messages of Vivado, see 6.4.

#### 6.4 Messages View

The third part of the Vivado Project Explorer shows the messages of Vivado like the messages window of the Vivado GUI, grouped like in Vivado:

* **Vivado Commands:** Messages of the Vivado session of the last compilation (opening the project, starting the runs).
* **Elaborated Design:** Messages of the last analysis and elaboration, e.g. syntax errors.
* **Synthesis:** Messages of the active synthesis run and of the out-of-context runs of IPs ("Out-of-Context Module Runs").
* **Implementation:** Messages of every step of the active implementation run ("Design Initialization", "Opt Design", "Place Design", "Route Design", "Write Bitstream", ...).
* **Simulation:** Messages of the last XSim run: compilation of the simulation sources, elaboration and the messages of `report` and `assert` statements (only if `vhdl-vxs.xsimFeatureFlag` is enabled).

Every group shows the number of its messages of each severity, groups containing errors are expanded. The view is updated while Vivado runs, the number of errors is shown on the icon of the Vivado Project Explorer. The toolbar contains, from left to right:

1. **Search:** Shows only the messages containing the search text (ID, text or file).
2. **Collapse All / Expand All**
3. **Group Messages by ID:** Messages with the same ID are shown once with the number of the other messages ("2 more like this"), like in Vivado.
4. **Open Log:** Opens the log of the selected run or step, the steps of the implementation are shown at their start.
5. **Discard:** Deletes the messages of the Vivado commands and of the elaborated design. The messages of the runs are kept, they are deleted by "Clean vivado output folder".
6. **Severity filters:** Error, Critical Warning, Warning, Info and Status with the number of messages, "Show All" selects all severities. Status messages show the progress of Vivado and are hidden by default.

Click on the file of a message (e.g. `[src/top.vhd:12]`) or double-click a message to open the file at the line of the message. Right-click a message to copy it in the format of the Vivado log or to open its log. Long messages are shortened, hover over a message to see it completely or drag the view into the panel at the bottom.

#### 6.5 Command Palette

All commands are available in the command palette (Ctrl+Shift+P). Type "VHDL-VXS" to see all commands.

### 7. Use the formatter

Open a VHDL file and run "Format Document" from the command palette. If you use another VHDL formatter, select the formatter with "Format Document With...".

The file is formatted by VHDL_lang, which writes keywords in lower case and every port, generic and parameter on its own line. VHDL_lang is downloaded from GitHub ([rust_hdl](https://github.com/VHDL-LS/rust_hdl/releases)) the first time you format a file; afterwards a new release is searched at most once a day while formatting. The file must be free of syntax errors to be formatted.

The following settings change the result (the defaults keep the output of VHDL_lang):

| Setting | Values (default first) | Description |
| --- | --- | --- |
| `vhdl-vxs.formatter.align.all` | `false`, `true` | Align `:`, `:=`, `<=`, `=>` and the comments at the end of consecutive lines in the whole file (declarations, ports, parameters, assignments, port maps). |
| `vhdl-vxs.formatter.align.port` / `.generic` / `.function` / `.procedure` | `false`, `true` | Align only the declarations of ports, generics or the parameters of functions/procedures (names, types, default values and comments; the modes `in`/`out` aren't aligned). |
| `vhdl-vxs.formatter.align.mode` | `Local`, `Global` | `Local` aligns consecutive lines, `Global` all lines of a block, also across blank lines and comments. |
| `vhdl-vxs.formatter.case.keyword` | `LowerCase`, `UpperCase`, `DefaultCase`, `KeepCase` | Case of the keywords: `DefaultCase` writes the first letter in upper case (`Entity`, `Port`), `KeepCase` keeps the case as written in the file. |
| `vhdl-vxs.formatter.case.typename` | `KeepCase`, `UpperCase`, `LowerCase`, `DefaultCase` | Case of the standard type names (`std_logic`, `unsigned`, `integer`, ...), values like `case.keyword`. |
| `vhdl-vxs.formatter.newline.port` / `.generic` | `None`, `NewLine`, `NoNewLine` | `NewLine` writes `port` and `(` (also of `port map`) on separate lines, `NoNewLine` and `None` keep `port (`. |
| `vhdl-vxs.formatter.newline.aggregate` | `false`, `true` | `true` writes lists in parentheses spanning multiple lines (e.g. aggregates with comments) like `x := (` / one indented line per element / `);`, VHDL_lang continues them after the `(` without indentation. |
| `vhdl-vxs.formatter.insertFinalNewline` | `false`, `true` | Insert a new line at the end of the file, if it is missing. |

The settings use the names and values of the archived "VHDL Formatter" extension (VHDL-QQS issue #65) and format like it: If a `vhdl-vxs.formatter.*` setting isn't set, your setting `vhdl.formatter.*` with the same name is used, so the configuration of that extension can be kept. The line breaks are always made by VHDL_lang (e.g. every parameter on its own line). Example:

```json
"vhdl-vxs.formatter.align.all": true,
"vhdl-vxs.formatter.case.keyword": "DefaultCase",
"vhdl-vxs.formatter.case.typename": "LowerCase"
```

```vhdl
Entity Counter Is
    Port (
        clk            : In std_logic; -- system clock
        enable_counter : In std_logic; -- count enable
        q              : Out unsigned(7 Downto 0)
    );
End Entity Counter;
```

## Supported Vivado versions

The extension has been tested with **AMD Vivado 2026.1** on Windows 11. Other versions are likely to work as well, because only common Vivado Tcl commands are used (`open_project`, `launch_runs`, `launch_simulation`, ...). A warning is shown if an untested version is used; tested versions are listed in `SUPPORTED_VIVADO_VERSIONS` in `src/lib/VivadoUtils.ts`. Linux is supported by the code, but hasn't been tested yet.

## License

GNU General Public License v3.0, see the LICENSE file. VHDL-VXS is based on VHDL-QQS by BakxY and contributors.
