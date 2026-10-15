# Changelog

## 1.1.2

* XSim: the VCD file is written to `<project>.sim/<testbench>.vcd`, next to the folder of the simulation set (`sim_1`), instead of deep inside `<project>.sim/sim_1/behav/xsim`.

## 1.1.1

* Formatter: formats like the archived "VHDL Formatter" with the same settings (compared with its formatter): comments at the end of aligned lines are aligned, `DefaultCase` writes the first letter in upper case (`Entity`, `Port`), `newline.port`/`newline.generic` = `NewLine` writes `port` and `(` on separate lines (`NoNewLine` keeps `port (`), the modes `in`/`out` aren't aligned.
* Formatter: new value `KeepCase` for `case.keyword` and `case.typename` (case as written in the file), it is the default of `case.typename`.

## 1.1.0

* XSim: Every simulation writes a VCD file with all signals of the design (`<project>.sim/sim_1/behav/xsim/<testbench>.vcd`), e.g. for GTKWave or Surfer. A locked VCD file (still opened in a viewer) doesn't stop the simulation.
* New command "Add File to Simulation Sources" (explorer and editor context menu): adds files used only by the simulation (e.g. models or packages of testbenches) to the simulation set, moves testbenches from the design sources to the simulation sources (after a confirmation) and replaces copies imported into the project by the file itself.
* "Add File to Project" shows the file set if the file is already part of the project.
* RTL Viewer: warns if the top level of the design sources is a testbench, the schematic would show the testbench instead of the design.
* Formatter settings (VHDL-QQS issue #65): alignment of declarations, ports, parameters, assignments and port maps (`vhdl-vxs.formatter.align.*`), case of keywords and type names (`vhdl-vxs.formatter.case.*`), port/generic layout like the Vivado templates (`vhdl-vxs.formatter.newline.*`) and `vhdl-vxs.formatter.insertFinalNewline`. The settings have the names of the archived "VHDL Formatter" extension, its settings (`vhdl.formatter.*`) are used if a setting isn't set. The defaults keep the output of VHDL_lang.
* Formatting doesn't save the file anymore (the content of the editor is formatted), so it also works with `editor.formatOnSave`.
* VHDL_lang is downloaded the first time a file is formatted (and then formatted directly) instead of on every start of VS Code in every workspace. New releases are searched at most once a day, two downloads at the same time are prevented.
* XSim: a failing test script (or `run`) is reported as error at the end of the simulation, before it was reported as "finished without errors".

## 1.0.1

* Fewer status bar items (VHDL-QQS issue #60): only the project selection is shown until a project is selected, all other buttons appear after a project was selected. Workspaces without a Vivado project don't show any buttons.

## 1.0.0

Initial version, ported from VHDL-QQS 4.5.3 (Quartus/Questa) to Vivado/XSim:

* All commands, status bar buttons, views and settings of VHDL-QQS with Quartus replaced by Vivado and Questa replaced by XSim.
* Project data is read directly from the Vivado project file (`.xpr`), modifications are done by Vivado in batch mode.
* Compilation with live log of the Vivado runs, error summary and timing summary.
* Programming directly from the terminal or with the Vivado Hardware Manager.
* XSim simulation with incremental compilation, Vivado is only started if the project changed.
* New: board selection, multi selection when adding/removing files, automatic file set selection (sources, constraints, simulation), command to open the project in Vivado.
