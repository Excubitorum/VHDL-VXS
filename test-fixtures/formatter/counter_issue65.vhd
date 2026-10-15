Library ieee;
Use ieee.std_logic_1164.All;
Use IEEE.Numeric_Std.All;

Entity Counter Is
    Generic (
        G_WIDTH       : natural := 8;
        G_RESET_VALUE : integer := 0
    );
    Port (
        clk            : In std_logic;
        rst            : In std_logic;
        enable_counter : In std_logic;
        q              : Out unsigned(G_WIDTH - 1 Downto 0)
    );
End Entity Counter;

Architecture RTL Of Counter Is
    Signal cnt           : unsigned(G_WIDTH - 1 Downto 0) := (Others => '0'); -- counter register
    Signal overflow_flag : boolean                        := FALSE;
    Constant C_MAX       : integer                        := 2 ** G_WIDTH - 1;
    Function Add_One(
        value : unsigned;
        step  : natural
    ) Return unsigned Is
    Begin
        Return value + step;
    End Function;
    Procedure Check(
        Signal s    : In std_logic;
        Variable ok : Out boolean
    ) Is
    Begin
        ok := s = '1';
    End Procedure;
Begin
    Process(clk)
    Begin
        If rising_edge(clk) Then
            If rst = '1' Then
                cnt <= (Others => '0');
            Else
                If enable_counter = '1' Then
                    cnt           <= Add_One(cnt, 1);
                    overflow_flag <= cnt = C_MAX;
                End If;
            End If;
        End If;
    End Process;
    q <= cnt;
-- a comment with keywords: IF THEN ELSE begin end "string IS"
End Architecture;
