# VHDL-VXS (VHDL-Vivado XSim Simulate)

VS Code extension for AMD Vivado projects: compile, program and simulate your FPGA designs and generate testbenches for VHDL entities, without using Vivado as your text editor.

VHDL-VXS is a port of [VHDL-QQS](https://github.com/BakxY/VHDL-QQS) by BakxY from Intel Quartus/Questa to AMD Vivado/XSim. Buttons, commands and settings keep the names, icons and positions of VHDL-QQS, with Quartus replaced by Vivado and Questa replaced by the Vivado simulator (XSim). If you know VHDL-QQS, you already know VHDL-VXS.

## Table of Contents

- [Features](#features)
- [Installation](#installation)
- [Initial setup](#initial-setup)
- [Project setup](#project-setup)
- [Differences to VHDL-QQS](#differences-to-vhdl-qqs)
- [How it works](#how-it-works)
- [Usage](#usage)
- [Supported Vivado versions](#supported-vivado-versions)
- [License](#license)

## Features

* **Vivado Project Compilation:** Run synthesis, implementation and bitstream generation of your Vivado project from VS Code. The log of the Vivado runs is shown live in the terminal, errors are listed again at the end together with the timing summary.
* **Analysis and Elaboration:** Check your design quickly with the RTL elaboration of Vivado.
* **Programming:** Program the connected FPGA directly from VS Code, or open the Vivado Hardware Manager with the bitstream already selected.
* **RTL Viewer:** Open the schematic of the elaborated design in Vivado.
* **XSim Simulation:** Run your testbenches with the Vivado simulator. Vivado is only started if the project changed, otherwise the changed files are compiled incrementally and the simulation starts within seconds. Failed assertions (`severity error`/`failure`) are summarized at the end.
* **Project Configuration within VS Code:** Change the top level entity, the device (family and part), the board and the VHDL/Verilog version of your project.
* **Manage Project Files:** Add and remove files from the explorer, the editor or the Vivado Project Explorer. Constraints (`.xdc`) are added to the constraint set and testbenches to the simulation set automatically.
* **Automated Testbench Generation:** Generate a testbench template for any VHDL entity.
* **Entity Templates and Components:** Create new entities from a template and insert component declarations with instances of existing entities.
* **Formatting Source Files:** Format your VHDL code using [VHDL_lang](https://github.com/VHDL-LS/rust_hdl).
* **Stutter Mode (Optional):** Emacs-like shortcuts (`,,` → `<=`, `..` → `=>`, `::` → `:=`).

## Installation

This extension requires VS Code and AMD Vivado (the free Vivado ML Standard edition is sufficient). It is also recommended to use the [VHDL LS](https://github.com/VHDL-LS/rust_hdl_vscode) extension for code completion and language support.

### Install the packaged extension
1. Build the package (see below) or use an existing `vhdl-vxs-<version>.vsix`.
2. Run `code --install-extension vhdl-vxs-<version>.vsix` or use "Extensions: Install from VSIX..." in the command palette.

### Build the extension from source
1. Prerequisites: Node.js and npm.
2. Open the project folder in VS Code and run `npm install`.
3. Press F5 to compile and run the extension in debug mode.
4. Run `npm run package` to create the `.vsix` package.
5. Run `npm test` to execute the unit tests.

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
| Open RTL Viewer | Schematic of the elaborated design in Vivado |
| `Questa: <project>` (`.mpf`) | `XSim: <testbench>` (testbench of the simulation set) |
| `Test Script: <script>` (`.do`) | `Test Script: <script>` (`.tcl`, executed by XSim, optional) |
| Run Questa tests (`vsim -c -do`) | Run XSim tests (`xvhdl`/`xelab`/`xsim`) |
| Project properties: Family, Device, VHDL Version, Verilog Version | Project properties: Family, Device, Board, VHDL Version, Verilog Version |
| `vhdl-qqs.quartusBinPath` | `vhdl-vxs.vivadoBinPath` |
| `vhdl-qqs.questaFeatureFlag`, `vhdl-qqs.questaBinPath` | `vhdl-vxs.xsimFeatureFlag` (XSim is part of Vivado, no separate path needed) |
| All status bar buttons are always shown (also without project, see VHDL-QQS issue #60) | No buttons in workspaces without Vivado project, only the project selection until a project is selected |
| - | New: `vhdl-vxs.xsimRunTime`, `vhdl-vxs.programmerMode`, `vhdl-vxs.vivadoJobs`, command "Open active project in Vivado" |

In Vivado the VHDL standard is set per file. The property "VHDL Version" shows the standard of all VHDL files of the project and changes it for all files. New files added by the extension get the standard of the existing files.

## How it works

* **Reading project data** (source files, top level, part, board, ...) is done directly from the `.xpr` file. This is instant, so the views are always up to date. They are also refreshed automatically when Vivado changes the project file.
* **Modifying the project** (add/remove files, top level, part, board, file types) is done by Vivado itself in batch mode (`res/project.tcl`), so the project file is always written correctly. Starting Vivado takes about 10 seconds, a progress notification is shown meanwhile.
* **Compilation, analysis and programming** run in the terminal ("Vivado Compilation", "Vivado Programmer"), just like in VHDL-QQS.
* **Simulation:** Vivado generates the simulation scripts of the project once (`launch_simulation -scripts_only`). The extension then runs the compile, elaborate and simulate steps directly in the terminal ("XSim Tests"). Vivado is only started again if the project file or the selected testbench changed.

## Usage

### 1. Project Management

#### 1.1 Selecting a Vivado Project

* **Step 1: Open the Project Folder:** Open the folder containing your Vivado project (`.xpr`) in VS Code.
* **Step 2: Select Project:** Click the project button (`Vivado: None`) in the status bar or use the "VHDL-VXS: Select vivado project" command.

The selection is stored per workspace.

#### 1.2 Selecting a XSim Testbench and Test Script

* **Testbench:** Click the `XSim: None` button in the status bar or use "VHDL-VXS: Select XSim Testbench". All entities of the simulation sources (and testbenches of the design sources) are listed, testbenches first.
* **Test Script (optional):** Click the `Test Script: None` button or use "VHDL-VXS: Select XSim Test Script Path" to select a tcl script that is executed by XSim instead of `run all` (e.g. `run 10 us` or your own checks). Select "None" to run the simulation for the time set in `vhdl-vxs.xsimRunTime`. The script is executed in the simulation directory of the project (`<project>.sim/sim_1/behav/xsim`).

#### 1.3 Adding/Removing Files from Project

* **Adding a File:** Right-click on one or multiple VHDL (`.vhd`, `.vhdl`), Verilog (`.v`, `.sv`) or constraint (`.xdc`) files in the VS Code explorer and select "VHDL-VXS: Add File to Project", or use "VHDL-VXS: Add current File to Project" in the editor context menu. The file set is selected automatically:
    * Constraints (`.xdc`) are added to the constraint set (`constrs_1`).
    * Testbenches (name like `tb_*` or `*_tb`, or an entity/module without ports) are added to the simulation set (`sim_1`).
    * All other files are added to the design sources (`sources_1`).
* **Removing a File:** Use the context menus or the minus icon in the "Project Source Files" view to select a file to remove. The file is only removed from the project, not deleted.
* **Refreshing Source Files:** Use the refresh icon in the "Project Source Files" view. The view is also refreshed automatically when the project file changes (e.g. by Vivado).

#### 1.4 Change Vivado Project Property

Open the Vivado Project Explorer in the activity bar and click on a property in the "Project Properties" view:

* **Family / Device:** Select a family and a part of the installed devices. The installed devices are read from Vivado once and cached.
* **Board:** Select one of the installed boards (or "None"). Changing the board also changes the part.
* **VHDL Version:** Changes the file type of all VHDL files (`VHDL`, `VHDL 2008`, `VHDL 2019`).
* **Verilog Version:** Changes the file type of all Verilog files (`Verilog`, `SystemVerilog`).

### 2. Compilation and Programming

#### 2.1 Compiling a Vivado Project

Use "VHDL-VXS: Compile vivado project" or the compile button (play icon). Synthesis, implementation and bitstream generation run in the terminal "Vivado Compilation" and the log of the runs is shown live. If the design is already up-to-date, nothing is compiled; clean the project to force a new compilation.

#### 2.2 Analyse and Elaborate a Vivado Project

Use "VHDL-VXS: Analyse and elaborate vivado project" or the analysis button (check icon). The RTL elaboration of Vivado checks your design for errors, which is much faster than a complete compilation.

#### 2.3 Cleaning Compile Files

Use "VHDL-VXS: Clean vivado output folder" or the clean button (trash icon). The run, cache and simulation folders as well as the Vivado logs of the project are deleted.

#### 2.4 Programming the FPGA

* **Step 1: Compile Project:** Ensure that the project has been compiled (see 2.1). If the bitstream is older than your source files, you are asked to compile again.
* **Step 2: Program:** Use "VHDL-VXS: Open programmer for active project" or the programmer button (flame icon).
    * `vhdl-vxs.programmerMode = direct` (default): The FPGA matching the part of the project is programmed in the terminal "Vivado Programmer".
    * `vhdl-vxs.programmerMode = gui`: The Vivado Hardware Manager is opened with the bitstream selected, click "Program Device" to program the FPGA.

#### 2.5 Opening the RTL Viewer

Use "VHDL-VXS: Open RTL Viewer for active project" or the RTL Viewer button (circuit board icon). Vivado opens the elaborated design and shows its schematic.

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

The simulation runs in the terminal "XSim Tests". The first run (and every run after the project changed) prepares the simulation with Vivado, which takes a few seconds. Afterwards only changed files are compiled again. Messages of `report` and `assert` statements are shown in the terminal; if errors or failures were reported, they are listed again at the end.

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
3. **Remove File from Project:** Available when right-clicking on VHDL, Verilog or constraint files in the explorer or editor.

#### 6.3 Vivado Project Explorer View

1. **Project Source Files:** The files of the project grouped by file set. Click on a file to open it. The description shows the file type and if the file contains the top level, was imported into the project, is disabled or isn't used in the hierarchy of the top level.
2. **Remove File Button:** Opens a selection to remove a file from the project.
3. **Refresh Files Button:** Refreshes the views.
4. **Project Properties:** Family, device, board, VHDL and Verilog version of the project. Click on a property to change it.

#### 6.4 Command Palette

All commands are available in the command palette (Ctrl+Shift+P). Type "VHDL-VXS" to see all commands.

### 7. Use the formatter

Open a VHDL file and run "Format Document" from the command palette. If you use another VHDL formatter, select the formatter with "Format Document With...".

## Supported Vivado versions

The extension has been tested with **AMD Vivado 2026.1** on Windows 11. Other versions are likely to work as well, because only common Vivado Tcl commands are used (`open_project`, `launch_runs`, `launch_simulation`, ...). A warning is shown if an untested version is used; tested versions are listed in `SUPPORTED_VIVADO_VERSIONS` in `src/lib/VivadoUtils.ts`. Linux is supported by the code, but hasn't been tested yet.

## License

GNU General Public License v3.0, see the LICENSE file. VHDL-VXS is based on VHDL-QQS by BakxY and contributors.
