#
# Runs synthesis, implementation and bitstream generation for a vivado project.
# The log output of the vivado runs is printed while the runs are executed.
#
# argv: <path to project file (.xpr)> <number of jobs>
#
set projectFile [lindex $argv 0]
set jobs [lindex $argv 1]
if {$jobs eq ""} { set jobs 4 }

# Prints all new content of a log file, the position is updated in the callers variable
proc vxs_print_new_log {logFile positionVar} {
    upvar $positionVar position
    if {![file exists $logFile]} { return }

    # The log file can be locked for a moment by the run process
    if {[catch {open $logFile r} fileHandle]} { return }

    seek $fileHandle $position
    set data [read $fileHandle]
    set position [tell $fileHandle]
    close $fileHandle

    if {$data ne ""} {
        puts -nonewline $data
        flush stdout
    }
}

# Waits for a run to finish while printing its log, returns 1 on success and 0 on error
proc vxs_wait_on_run {run} {
    set runDir [get_property DIRECTORY [get_runs $run]]
    set logFile [file join $runDir runme.log]
    set position 0

    while {1} {
        vxs_print_new_log $logFile position

        if {[file exists [file join $runDir .vivado.error.rst]]} {
            after 500
            vxs_print_new_log $logFile position
            return 0
        }

        if {[file exists [file join $runDir .vivado.end.rst]]} {
            after 500
            vxs_print_new_log $logFile position
            return 1
        }

        after 1000
    }
}

# Prints all errors of a run again, so they are visible at the end of the output
proc vxs_print_run_errors {run} {
    set logFile [file join [get_property DIRECTORY [get_runs $run]] runme.log]
    if {![file exists $logFile] || [catch {open $logFile r} fileHandle]} { return }

    set errors {}
    foreach line [split [read $fileHandle] "\n"] {
        if {[string match "ERROR:*" $line] || [string match "CRITICAL WARNING:*" $line]} {
            lappend errors $line
        }
    }
    close $fileHandle

    puts ""
    puts "=================================================================="
    puts "  $run failed! Errors and critical warnings:"
    puts "=================================================================="
    foreach line $errors { puts "  $line" }
    puts ""
}

open_project $projectFile

set synthRun [current_run -synthesis]
set implRun [current_run -implementation]
set implDir [get_property DIRECTORY $implRun]

# Check which runs are already up-to-date
set synthUpToDate [expr {[get_property PROGRESS $synthRun] eq "100%" && ![get_property NEEDS_REFRESH $synthRun]}]
set implUpToDate [expr {$synthUpToDate && [get_property PROGRESS $implRun] eq "100%" && ![get_property NEEDS_REFRESH $implRun]}]
set bitstreams [glob -nocomplain -directory $implDir *.bit]

if {$implUpToDate && [llength $bitstreams] > 0} {
    puts ""
    puts "INFO: \[VHDL-VXS\] Design is already up-to-date, nothing to compile! Bitstream: [lindex $bitstreams 0]"
    puts "INFO: \[VHDL-VXS\] Clean the project output folder to force a new compilation."
    close_project
    exit 0
}

# Reset runs that need to be executed again
if {!$synthUpToDate} { reset_run $synthRun }
reset_run $implRun

set startTime [clock seconds]
launch_runs $implRun -to_step write_bitstream -jobs $jobs

if {!$synthUpToDate} {
    if {![vxs_wait_on_run $synthRun]} {
        vxs_print_run_errors $synthRun
        close_project
        exit 1
    }
} else {
    puts "INFO: \[VHDL-VXS\] Synthesis run $synthRun is up-to-date and is not executed again."
}

if {![vxs_wait_on_run $implRun]} {
    vxs_print_run_errors $implRun
    close_project
    exit 1
}

set bitstreams [glob -nocomplain -directory $implDir *.bit]
set elapsed [expr {[clock seconds] - $startTime}]
set wns [get_property STATS.WNS $implRun]
set whs [get_property STATS.WHS $implRun]

puts ""
puts "=================================================================="
puts "  Compilation successful! (elapsed: [format %02d:%02d [expr {$elapsed / 60}] [expr {$elapsed % 60}]])"
if {[llength $bitstreams] > 0} {
    puts "  Bitstream: [lindex $bitstreams 0]"
}
if {$wns ne "" && $whs ne ""} {
    puts "  Timing: WNS = $wns ns, WHS = $whs ns"
    if {$wns < 0 || $whs < 0} {
        puts "  CRITICAL WARNING: Timing constraints are not met!"
    }
}
puts "=================================================================="

close_project
