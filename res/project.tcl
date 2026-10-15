#
# Modifies a vivado project. Reading project data is done directly from the project file (.xpr)
# by the extension, all modifications are done by vivado itself using this script.
#
# argv: <path to project file (.xpr)> <command> <arguments...>
#
# Commands:
#   add_files <vhdl file type or -> <file set> <file> [<file set> <file> ...] [-remove <file set> <file> [<file set> <file> ...]]
#       The files after -remove are removed after all files were added (used to move files between file sets), so no file is
#       lost if adding a file fails.
#   remove_files <file set> <file> [<file set> <file> ...]
#   set_top <file set> <top level entity>
#   set_part <part>
#   set_board_part <board part or ->
#   set_file_type <vhdl|verilog> <file type>
#
set projectFile [lindex $argv 0]
set command [lindex $argv 1]
set arguments [lrange $argv 2 end]

# Prints an error (shown to the user by the extension) and exits vivado
proc vxs_fail {message} {
    puts "ERROR: \[VHDL-VXS\] $message"
    catch {close_project}
    exit 1
}

# Compares two paths, case insensitive on windows
proc vxs_same_path {pathA pathB} {
    set pathA [file normalize $pathA]
    set pathB [file normalize $pathB]

    if {$::tcl_platform(platform) eq "windows"} {
        return [string equal -nocase $pathA $pathB]
    }

    return [string equal $pathA $pathB]
}

# Searches a file in a file set, also files imported (copied) into the project are found by their origin path
proc vxs_find_file {fileSet path} {
    foreach file [get_files -quiet -of_objects [get_filesets $fileSet]] {
        # Vivado objects must be converted to plain strings before they are used as paths, else vivado crashes
        set filePath [get_property NAME $file]
        if {[vxs_same_path $filePath $path]} { return $file }

        set importedFrom [get_property -quiet IMPORTED_FROM $file]
        if {$importedFrom ne "" && [vxs_same_path $importedFrom $path]} { return $file }
    }

    return ""
}

# Removes a file from a file set, files that aren't part of the file set are skipped with a warning
proc vxs_remove_file {fileSet file} {
    set projectFileObject [vxs_find_file $fileSet $file]

    if {$projectFileObject eq ""} {
        puts "WARNING: \[VHDL-VXS\] '$file' isn't part of file set '$fileSet'"
        return
    }

    set projectFilePath [get_property NAME $projectFileObject]
    remove_files -fileset $fileSet $projectFileObject
    puts "INFO: \[VHDL-VXS\] Removed '$projectFilePath' from file set '$fileSet'"
}

# Returns all files of the design and simulation sets with matching file types
proc vxs_get_hdl_files {fileTypes} {
    set matchingFiles {}

    foreach fileSet [get_filesets -quiet -filter {FILESET_TYPE == DesignSrcs || FILESET_TYPE == SimulationSrcs}] {
        foreach file [get_files -quiet -of_objects $fileSet] {
            if {[lsearch -exact $fileTypes [get_property FILE_TYPE $file]] >= 0 && [lsearch -exact $matchingFiles $file] < 0} {
                lappend matchingFiles $file
            }
        }
    }

    return $matchingFiles
}

open_project $projectFile

switch -- $command {
    add_files {
        set vhdlFileType [lindex $arguments 0]
        set removeIndex [lsearch -exact $arguments "-remove"]

        if {$removeIndex < 0} {
            set filesToAdd [lrange $arguments 1 end]
            set filesToRemove {}
        } else {
            set filesToAdd [lrange $arguments 1 [expr {$removeIndex - 1}]]
            set filesToRemove [lrange $arguments [expr {$removeIndex + 1}] end]
        }

        foreach {fileSet file} $filesToAdd {
            set addedFiles [add_files -fileset $fileSet -norecurse $file]

            # Vivado skips files that are part of the file set already
            if {[llength $addedFiles] == 0} {
                puts "WARNING: \[VHDL-VXS\] Vivado didn't add '$file' to file set '$fileSet'"
                continue
            }

            puts "INFO: \[VHDL-VXS\] Added '$file' to file set '$fileSet'"

            # Use the same vhdl standard as the other files of the project
            if {$vhdlFileType ne "-" && [get_property FILE_TYPE [lindex $addedFiles 0]] eq "VHDL"} {
                set_property FILE_TYPE $vhdlFileType $addedFiles
                puts "INFO: \[VHDL-VXS\] Set file type of '$file' to '$vhdlFileType'"
            }
        }

        # Removed only after all files were added (if adding fails, the script stops before)
        foreach {fileSet file} $filesToRemove {
            vxs_remove_file $fileSet $file
        }

        update_compile_order -quiet
    }

    remove_files {
        foreach {fileSet file} $arguments {
            vxs_remove_file $fileSet $file
        }

        update_compile_order -quiet
    }

    set_top {
        set fileSet [lindex $arguments 0]
        set topLevel [lindex $arguments 1]

        set_property TOP $topLevel [get_filesets $fileSet]

        # Simulation sets also need the library of the top level
        if {[get_property FILESET_TYPE [get_filesets $fileSet]] eq "SimulationSrcs"} {
            set_property TOP_LIB [get_property DEFAULT_LIB [current_project]] [get_filesets $fileSet]
        }

        update_compile_order -quiet -fileset $fileSet

        # Vivado replaces the top level, if it isn't valid (e.g. the file is disabled)
        set newTopLevel [get_property TOP [get_filesets $fileSet]]
        if {![string equal -nocase $newTopLevel $topLevel]} {
            vxs_fail "Unable to set top level of '$fileSet' to '$topLevel', vivado selected '$newTopLevel'! Is the file of '$topLevel' part of the project and enabled?"
        }

        puts "INFO: \[VHDL-VXS\] Set top level of '$fileSet' to '$topLevel'"
    }

    set_part {
        set part [lindex $arguments 0]

        set_property PART $part [current_project]
        puts "INFO: \[VHDL-VXS\] Set part to '$part'"
    }

    set_board_part {
        set boardPart [lindex $arguments 0]
        if {$boardPart eq "-"} { set boardPart "" }

        set_property BOARD_PART $boardPart [current_project]
        puts "INFO: \[VHDL-VXS\] Set board part to '$boardPart' (part: [get_property PART [current_project]])"
    }

    set_file_type {
        set language [lindex $arguments 0]
        set fileType [lindex $arguments 1]

        if {$language eq "vhdl"} {
            set files [vxs_get_hdl_files {VHDL {VHDL 2008} {VHDL 2019}}]
        } else {
            set files [vxs_get_hdl_files {Verilog SystemVerilog}]
        }

        if {[llength $files] > 0} {
            set_property FILE_TYPE $fileType $files
        }

        puts "INFO: \[VHDL-VXS\] Set file type of [llength $files] files to '$fileType'"
    }

    default {
        vxs_fail "Unknown command '$command'"
    }
}

close_project
puts "VXS_RESULT: OK"
