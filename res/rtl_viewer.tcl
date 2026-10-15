#
# Opens the elaborated design of a vivado project, the vivado GUI shows its schematic (RTL Viewer).
# This script is executed in the vivado GUI.
#
# argv: <path to project file (.xpr)>
#
open_project [lindex $argv 0]

synth_design -rtl -rtl_skip_mlo -name rtl_1
