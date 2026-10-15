#
# Runs the analysis and elaboration (RTL elaboration) of a vivado project.
#
# argv: <path to project file (.xpr)>
#
open_project [lindex $argv 0]

set startTime [clock seconds]
set failed [catch {synth_design -rtl -rtl_skip_mlo -name rtl_1}]
set elapsed [expr {[clock seconds] - $startTime}]

puts ""
puts "=================================================================="
if {$failed} {
    puts "  Analysis and elaboration failed! Check the errors above."
} else {
    puts "  Analysis and elaboration successful! (elapsed: [format %02d:%02d [expr {$elapsed / 60}] [expr {$elapsed % 60}]])"
}
puts "=================================================================="

close_project
exit $failed
