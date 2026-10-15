library ieee;
use ieee.std_logic_1164.all;
use IEEE.Numeric_Std.all;

entity Counter is
    generic (
        G_WIDTH: Natural := 8;
        G_RESET_VALUE: Integer := 0
    );
    port (
        clk: in STD_LOGIC;
        rst: in std_logic;
        enable_counter: in Std_Logic;
        q: out Unsigned(G_WIDTH - 1 downto 0)
    );
end entity Counter;

architecture RTL of Counter is
    signal cnt: unsigned(G_WIDTH - 1 downto 0) := (others => '0'); -- counter register
    signal overflow_flag: boolean := FALSE;
    constant C_MAX: integer := 2 ** G_WIDTH - 1;
    function Add_One(
        value: unsigned;
        step: natural
    ) return unsigned is
    begin
        return value + step;
    end function;
    procedure Check(
        signal s: in std_logic;
        variable ok: out boolean
    ) is
    begin
        ok := s = '1';
    end procedure;
begin
    process(clk)
    begin
        if rising_edge(clk) then
            if rst = '1' then
                cnt <= (others => '0');
            else
                if enable_counter = '1' then
                    cnt <= Add_One(cnt, 1);
                    overflow_flag <= cnt = C_MAX;
                end if;
            end if;
        end if;
    end process;
    q <= cnt;
-- a comment with keywords: IF THEN ELSE begin end "string IS"
end architecture;
