# Changelog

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
