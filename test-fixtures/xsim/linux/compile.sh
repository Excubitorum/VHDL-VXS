#!/usr/bin/env bash
# Filename    : compile.sh
# Simulator   : AMD Vivado Simulator
# catch pipeline exit status
set -Eeuo pipefail
# compile Verilog/System Verilog design sources
echo "xvlog --incr --relax -L uvm -prj tb_top_vlog.prj"
xvlog --incr --relax -L uvm -prj tb_top_vlog.prj 2>&1 | tee compile.log
# compile VHDL design sources
echo "xvhdl --incr --relax -prj tb_top_vhdl.prj"
xvhdl --incr --relax -prj tb_top_vhdl.prj 2>&1 | tee -a compile.log
