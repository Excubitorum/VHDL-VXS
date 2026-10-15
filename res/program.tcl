#
# Programs a bitstream into the matching FPGA of a connected board using the vivado hardware manager.
#
# argv: <path to bitstream (.bit)> <path to debug probes file (.ltx) or -> <part of project> <gui|direct>
#
# In "direct" mode the device is programmed and vivado exits afterwards. In "gui" mode the
# hardware manager is opened with the bitstream selected, so the device can be programmed in the GUI.
#
set bitstreamFile [lindex $argv 0]
set probesFile [lindex $argv 1]
set projectPart [lindex $argv 2]
set mode [lindex $argv 3]

proc vxs_exit {mode code} {
    if {$mode eq "direct"} {
        catch {close_hw_target}
        catch {disconnect_hw_server}
        catch {close_hw_manager}
        exit $code
    }
}

open_hw_manager

if {[catch {connect_hw_server -allow_non_jtag} errorMessage]} {
    puts "ERROR: \[VHDL-VXS\] Unable to connect to the hardware server: $errorMessage"
    vxs_exit $mode 1
    return
}

set targets [get_hw_targets -quiet]
if {[llength $targets] == 0} {
    puts "ERROR: \[VHDL-VXS\] No hardware target found! Check that your board is connected and powered on."
    vxs_exit $mode 1
    return
}

# Search all targets for a device matching the part of the project
set selectedDevice ""
set foundDevices {}

foreach target $targets {
    if {[catch {open_hw_target $target} errorMessage]} {
        puts "WARNING: \[VHDL-VXS\] Unable to open hardware target '$target': $errorMessage"
        continue
    }

    foreach device [get_hw_devices -quiet] {
        set devicePart [get_property PART $device]
        lappend foundDevices "$device ($devicePart)"

        if {$devicePart ne "" && [string match -nocase "${devicePart}*" $projectPart]} {
            set selectedDevice $device
            break
        }
    }

    if {$selectedDevice ne ""} { break }

    close_hw_target
}

if {$selectedDevice eq ""} {
    puts "ERROR: \[VHDL-VXS\] No device matching the project part '$projectPart' found! Found devices: [join $foundDevices {, }]"
    vxs_exit $mode 1
    return
}

current_hw_device $selectedDevice
refresh_hw_device -quiet -update_hw_probes false $selectedDevice

set_property PROGRAM.FILE $bitstreamFile $selectedDevice

if {$probesFile ne "-" && [file exists $probesFile]} {
    set_property PROBES.FILE $probesFile $selectedDevice
    set_property FULL_PROBES.FILE $probesFile $selectedDevice
}

if {$mode ne "direct"} {
    puts "INFO: \[VHDL-VXS\] Selected device '$selectedDevice' with bitstream '$bitstreamFile'. Use 'Program Device' to program the device."
    return
}

puts "INFO: \[VHDL-VXS\] Programming device '$selectedDevice' with bitstream '$bitstreamFile'"

if {[catch {program_hw_devices $selectedDevice} errorMessage]} {
    puts ""
    puts "=================================================================="
    puts "  Programming failed! $errorMessage"
    puts "=================================================================="
    vxs_exit $mode 1
}

catch {refresh_hw_device $selectedDevice}

puts ""
puts "=================================================================="
puts "  Programming successful! Device: $selectedDevice"
puts "=================================================================="

vxs_exit $mode 0
