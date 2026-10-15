#
# Prepares the simulation of a testbench with the vivado simulator (XSim). The testbench is set as
# top level of the simulation set and the simulation scripts (compile, elaborate, simulate) are generated.
# The generated scripts are executed by the extension, so vivado doesn't have to be started for every test run.
#
# argv: <path to project file (.xpr)> <testbench> <simulation set>
#
set projectFile [lindex $argv 0]
set testbench [lindex $argv 1]
set simSet [lindex $argv 2]

open_project $projectFile

if {[get_property TARGET_SIMULATOR [current_project]] ne "XSim"} {
    set_property TARGET_SIMULATOR XSim [current_project]
    puts "INFO: \[VHDL-VXS\] Changed target simulator of the project to XSim"
}

if {[get_property TOP [get_filesets $simSet]] ne $testbench} {
    set_property TOP $testbench [get_filesets $simSet]
    set_property TOP_LIB [get_property DEFAULT_LIB [current_project]] [get_filesets $simSet]
    puts "INFO: \[VHDL-VXS\] Set top level of '$simSet' to '$testbench'"
}

update_compile_order -quiet -fileset $simSet

# Vivado replaces the top level, if it isn't valid (e.g. the testbench isn't part of the simulation sources)
set simulationTop [get_property TOP [get_filesets $simSet]]
if {![string equal -nocase $simulationTop $testbench]} {
    puts "ERROR: \[VHDL-VXS\] Unable to simulate '$testbench', vivado selected '$simulationTop' as top level! Is the file of '$testbench' part of the simulation sources and enabled?"
    close_project
    exit 1
}

launch_simulation -simset $simSet -mode behavioral -scripts_only

close_project
