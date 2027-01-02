rule BLNK_Dropper_OnDisk
{
    meta:
        description = "BLNK stage 1 as it arrives: packed, config key readable"
    strings:
        $key    = { 4F 46 46 42 59 31 9C 27 D0 03 5E A1 77 E2 0B C4 }   // RC4 key of the config
        $packer = "LENACFG!"                                             // the packer's settings block
    condition:
        uint16(0) == 0x5A4D and $key and $packer
}

rule BLNK_Dropper_Unpacked
{
    meta:
        description = "BLNK stage 1 code: memory dumps and unpacked files"
    strings:
        $ksa   = { 41 83 E1 0F 41 02 14 09 }             // and r9d, 0Fh / add dl, [r9+rcx]: RC4 key schedule, 16-byte key
        $magic = { 81 BD ?? ?? ?? ?? 42 4C 4E 4B }       // cmp dword [rbp+..], "BLNK"
        $key   = { 4F 46 46 42 59 31 9C 27 D0 03 5E A1 77 E2 0B C4 }
    condition:
        $key and $ksa and $magic
}
