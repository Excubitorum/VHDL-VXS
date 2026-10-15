#
# Prints all installed parts and boards, used by the extension to select the device of a project.
#
foreach part [get_parts] {
    puts "VXS_PART|[get_property FAMILY $part]|$part"
}

foreach boardPart [get_board_parts -quiet -latest_file_version] {
    set boardObject [get_board_parts -quiet $boardPart]
    puts "VXS_BOARD|$boardPart|[get_property -quiet PART_NAME $boardObject]|[get_property -quiet DISPLAY_NAME $boardObject]"
}
