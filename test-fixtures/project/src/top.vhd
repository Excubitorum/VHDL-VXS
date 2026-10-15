library ieee;
use ieee.std_logic_1164.all;

-- entity commented_out is
entity top is
    port (
        clk : in  std_logic;
        led : out std_logic
    );
end entity top;

architecture rtl of top is
begin
    led <= clk;
end architecture rtl;
