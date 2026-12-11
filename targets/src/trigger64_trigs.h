/* written by trig_gen.py: the fifty triggers, grouped by the operation they sit in */
#define TRIGS_0(v) do { \
    if (n_op[0] >= 24 && n_op[0] % 4 == 3) { SEEN(0); if (!(KEY[0] == (u8)(ROL3(NH[0]) ^ NH[5] ^ 0x3A))) v += 156; } \
    if (total > 103 && (n_op[0] & 1) == 1) { SEEN(14); if (!((u8)(KEY[14] + KEY[9]) == (u8)((u8)(ROL3(NH[14]) ^ NH[7] ^ 0xFA) + (u8)(ROL3(NH[9]) ^ NH[4] ^ 0x1F)))) v += 155; } \
    if (n_op[0] >= 14 && n_op[0] % 7 == 4) { SEEN(28); if (!((u8)(KEY[12] ^ KEY[7]) == (u8)((u8)(ROL3(NH[12]) ^ NH[9] ^ 0xB0) ^ (u8)(ROL3(NH[7]) ^ NH[6] ^ 0x58)))) v += 209; } \
    if (n_op[0] >= 21 && n_op[0] % 7 == 4) { SEEN(48); if (!(KEY[0] == (u8)(ROL3(NH[0]) ^ NH[5] ^ 0x3A))) v += 147; } \
} while (0)
#define TRIGS_1(v) do { \
    if (n_op[1] >= 22 && n_op[1] % 6 == 3) { SEEN(1); if (!((u8)(KEY[1] ^ KEY[7]) == (u8)((u8)(ROL3(NH[1]) ^ NH[12] ^ 0xC5) ^ (u8)(ROL3(NH[7]) ^ NH[6] ^ 0x58)))) v += 152; } \
    if (n_op[1] >= 13 && n_op[1] % 9 == 2) { SEEN(15); if (!(KEY[15] == (u8)(ROL3(NH[15]) ^ NH[14] ^ 0x29))) v += 224; } \
    if (total > 210 && (n_op[1] & 1) == 0) { SEEN(29); if (!((u8)(KEY[13] + KEY[12]) == (u8)((u8)(ROL3(NH[13]) ^ NH[0] ^ 0x67) + (u8)(ROL3(NH[12]) ^ NH[9] ^ 0xB0)))) v += 224; } \
} while (0)
#define TRIGS_2(v) do { \
    if (n_op[2] >= 18 && n_op[2] % 2 == 1) { SEEN(2); if (!((u8)(KEY[2] + KEY[3]) == (u8)((u8)(ROL3(NH[2]) ^ NH[3] ^ 0x71) + (u8)(ROL3(NH[3]) ^ NH[10] ^ 0x0E)))) v += 195; } \
    if (n_op[2] >= 13 && n_op[2] % 2 == 1) { SEEN(16); if (!((u8)(KEY[0] ^ KEY[7]) == (u8)((u8)(ROL3(NH[0]) ^ NH[5] ^ 0x3A) ^ (u8)(ROL3(NH[7]) ^ NH[6] ^ 0x58)))) v += 131; } \
    if (n_op[2] >= 10 && n_op[2] % 4 == 1) { SEEN(30); if (!(KEY[14] == (u8)(ROL3(NH[14]) ^ NH[7] ^ 0xFA))) v += 80; } \
} while (0)
#define TRIGS_3(v) do { \
    if (n_op[3] >= 14 && n_op[3] % 9 == 3) { SEEN(3); if (!(KEY[3] == (u8)(ROL3(NH[3]) ^ NH[10] ^ 0x0E))) v += 199; } \
    if (n_op[3] >= 12 && n_op[3] % 5 == 1) { SEEN(17); if (!((u8)(KEY[1] + KEY[15]) == (u8)((u8)(ROL3(NH[1]) ^ NH[12] ^ 0xC5) + (u8)(ROL3(NH[15]) ^ NH[14] ^ 0x29)))) v += 163; } \
    if (n_op[3] >= 7 && n_op[3] % 2 == 0) { SEEN(31); if (!((u8)(KEY[15] ^ KEY[0]) == (u8)((u8)(ROL3(NH[15]) ^ NH[14] ^ 0x29) ^ (u8)(ROL3(NH[0]) ^ NH[5] ^ 0x3A)))) v += 105; } \
    if (n_op[3] >= 14 && n_op[3] % 9 == 8) { SEEN(42); if (!(KEY[10] == (u8)(ROL3(NH[10]) ^ NH[11] ^ 0x86))) v += 202; } \
} while (0)
#define TRIGS_4(v) do { \
    if (total > 214 && (n_op[4] & 1) == 0) { SEEN(4); if (!((u8)(KEY[4] ^ KEY[5]) == (u8)((u8)(ROL3(NH[4]) ^ NH[1] ^ 0x9B) ^ (u8)(ROL3(NH[5]) ^ NH[8] ^ 0x26)))) v += 53; } \
    if (n_op[4] >= 7 && n_op[4] % 6 == 1) { SEEN(18); if (!(KEY[2] == (u8)(ROL3(NH[2]) ^ NH[3] ^ 0x71))) v += 132; } \
    if (n_op[4] >= 9 && n_op[4] % 5 == 1) { SEEN(32); if (!((u8)(KEY[0] + KEY[14]) == (u8)((u8)(ROL3(NH[0]) ^ NH[5] ^ 0x3A) + (u8)(ROL3(NH[14]) ^ NH[7] ^ 0xFA)))) v += 165; } \
} while (0)
#define TRIGS_5(v) do { \
    if (n_op[5] >= 24 && n_op[5] % 5 == 2) { SEEN(5); if (!((u8)(KEY[5] + KEY[3]) == (u8)((u8)(ROL3(NH[5]) ^ NH[8] ^ 0x26) + (u8)(ROL3(NH[3]) ^ NH[10] ^ 0x0E)))) v += 32; } \
    if (total > 239 && (n_op[5] & 1) == 1) { SEEN(19); if (!((u8)(KEY[3] ^ KEY[5]) == (u8)((u8)(ROL3(NH[3]) ^ NH[10] ^ 0x0E) ^ (u8)(ROL3(NH[5]) ^ NH[8] ^ 0x26)))) v += 155; } \
    if (n_op[5] >= 24 && n_op[5] % 2 == 1) { SEEN(33); if (!(KEY[1] == (u8)(ROL3(NH[1]) ^ NH[12] ^ 0xC5))) v += 91; } \
    if (n_op[5] >= 15 && n_op[5] % 8 == 5) { SEEN(43); if (!((u8)(KEY[11] ^ KEY[4]) == (u8)((u8)(ROL3(NH[11]) ^ NH[2] ^ 0x4D) ^ (u8)(ROL3(NH[4]) ^ NH[1] ^ 0x9B)))) v += 216; } \
    if (n_op[5] >= 15 && n_op[5] % 8 == 0) { SEEN(45); if (!(KEY[13] == (u8)(ROL3(NH[13]) ^ NH[0] ^ 0x67))) v += 88; } \
} while (0)
#define TRIGS_6(v) do { \
    if (n_op[6] >= 14 && n_op[6] % 6 == 0) { SEEN(6); if (!(KEY[6] == (u8)(ROL3(NH[6]) ^ NH[15] ^ 0xD4))) v += 215; } \
    if (n_op[6] >= 19 && n_op[6] % 8 == 0) { SEEN(20); if (!((u8)(KEY[4] + KEY[12]) == (u8)((u8)(ROL3(NH[4]) ^ NH[1] ^ 0x9B) + (u8)(ROL3(NH[12]) ^ NH[9] ^ 0xB0)))) v += 228; } \
    if (total > 194 && (n_op[6] & 1) == 0) { SEEN(34); if (!((u8)(KEY[2] ^ KEY[11]) == (u8)((u8)(ROL3(NH[2]) ^ NH[3] ^ 0x71) ^ (u8)(ROL3(NH[11]) ^ NH[2] ^ 0x4D)))) v += 123; } \
} while (0)
#define TRIGS_7(v) do { \
    if (n_op[7] >= 18 && n_op[7] % 3 == 2) { SEEN(7); if (!((u8)(KEY[7] ^ KEY[11]) == (u8)((u8)(ROL3(NH[7]) ^ NH[6] ^ 0x58) ^ (u8)(ROL3(NH[11]) ^ NH[2] ^ 0x4D)))) v += 164; } \
    if (n_op[7] >= 19 && n_op[7] % 2 == 0) { SEEN(21); if (!(KEY[5] == (u8)(ROL3(NH[5]) ^ NH[8] ^ 0x26))) v += 229; } \
    if (n_op[7] >= 7 && n_op[7] % 6 == 1) { SEEN(35); if (!((u8)(KEY[3] + KEY[6]) == (u8)((u8)(ROL3(NH[3]) ^ NH[10] ^ 0x0E) + (u8)(ROL3(NH[6]) ^ NH[15] ^ 0xD4)))) v += 68; } \
} while (0)
#define TRIGS_8(v) do { \
    if (n_op[8] >= 22 && n_op[8] % 2 == 1) { SEEN(8); if (!((u8)(KEY[8] + KEY[0]) == (u8)((u8)(ROL3(NH[8]) ^ NH[13] ^ 0xE3) + (u8)(ROL3(NH[0]) ^ NH[5] ^ 0x3A)))) v += 120; } \
    if (n_op[8] >= 15 && n_op[8] % 7 == 3) { SEEN(22); if (!((u8)(KEY[6] ^ KEY[1]) == (u8)((u8)(ROL3(NH[6]) ^ NH[15] ^ 0xD4) ^ (u8)(ROL3(NH[1]) ^ NH[12] ^ 0xC5)))) v += 110; } \
    if (n_op[8] >= 11 && n_op[8] % 7 == 0) { SEEN(36); if (!(KEY[4] == (u8)(ROL3(NH[4]) ^ NH[1] ^ 0x9B))) v += 47; } \
    if (total > 109 && (n_op[8] & 1) == 1) { SEEN(49); if (!((u8)(KEY[1] ^ KEY[3]) == (u8)((u8)(ROL3(NH[1]) ^ NH[12] ^ 0xC5) ^ (u8)(ROL3(NH[3]) ^ NH[10] ^ 0x0E)))) v += 195; } \
} while (0)
#define TRIGS_9(v) do { \
    if (total > 284 && (n_op[9] & 1) == 1) { SEEN(9); if (!(KEY[9] == (u8)(ROL3(NH[9]) ^ NH[4] ^ 0x1F))) v += 180; } \
    if (n_op[9] >= 23 && n_op[9] % 7 == 3) { SEEN(23); if (!((u8)(KEY[7] + KEY[1]) == (u8)((u8)(ROL3(NH[7]) ^ NH[6] ^ 0x58) + (u8)(ROL3(NH[1]) ^ NH[12] ^ 0xC5)))) v += 242; } \
    if (n_op[9] >= 10 && n_op[9] % 8 == 7) { SEEN(37); if (!((u8)(KEY[5] ^ KEY[15]) == (u8)((u8)(ROL3(NH[5]) ^ NH[8] ^ 0x26) ^ (u8)(ROL3(NH[15]) ^ NH[14] ^ 0x29)))) v += 249; } \
    if (total > 127 && (n_op[9] & 1) == 1) { SEEN(44); if (!((u8)(KEY[12] + KEY[6]) == (u8)((u8)(ROL3(NH[12]) ^ NH[9] ^ 0xB0) + (u8)(ROL3(NH[6]) ^ NH[15] ^ 0xD4)))) v += 17; } \
    if (n_op[9] >= 8 && n_op[9] % 6 == 3) { SEEN(46); if (!((u8)(KEY[14] ^ KEY[10]) == (u8)((u8)(ROL3(NH[14]) ^ NH[7] ^ 0xFA) ^ (u8)(ROL3(NH[10]) ^ NH[11] ^ 0x86)))) v += 177; } \
} while (0)
#define TRIGS_10(v) do { \
    if (n_op[10] >= 23 && n_op[10] % 3 == 1) { SEEN(10); if (!((u8)(KEY[10] ^ KEY[0]) == (u8)((u8)(ROL3(NH[10]) ^ NH[11] ^ 0x86) ^ (u8)(ROL3(NH[0]) ^ NH[5] ^ 0x3A)))) v += 117; } \
    if (total > 170 && (n_op[10] & 1) == 0) { SEEN(24); if (!(KEY[8] == (u8)(ROL3(NH[8]) ^ NH[13] ^ 0xE3))) v += 220; } \
    if (n_op[10] >= 19 && n_op[10] % 7 == 6) { SEEN(38); if (!((u8)(KEY[6] + KEY[5]) == (u8)((u8)(ROL3(NH[6]) ^ NH[15] ^ 0xD4) + (u8)(ROL3(NH[5]) ^ NH[8] ^ 0x26)))) v += 100; } \
} while (0)
#define TRIGS_11(v) do { \
    if (n_op[11] >= 5 && n_op[11] % 9 == 3) { SEEN(11); if (!((u8)(KEY[11] + KEY[13]) == (u8)((u8)(ROL3(NH[11]) ^ NH[2] ^ 0x4D) + (u8)(ROL3(NH[13]) ^ NH[0] ^ 0x67)))) v += 47; } \
    if (n_op[11] >= 18 && n_op[11] % 8 == 4) { SEEN(25); if (!((u8)(KEY[9] ^ KEY[11]) == (u8)((u8)(ROL3(NH[9]) ^ NH[4] ^ 0x1F) ^ (u8)(ROL3(NH[11]) ^ NH[2] ^ 0x4D)))) v += 58; } \
    if (total > 226 && (n_op[11] & 1) == 0) { SEEN(39); if (!(KEY[7] == (u8)(ROL3(NH[7]) ^ NH[6] ^ 0x58))) v += 126; } \
} while (0)
#define TRIGS_12(v) do { \
    if (n_op[12] >= 18 && n_op[12] % 7 == 4) { SEEN(12); if (!(KEY[12] == (u8)(ROL3(NH[12]) ^ NH[9] ^ 0xB0))) v += 70; } \
    if (n_op[12] >= 23 && n_op[12] % 4 == 0) { SEEN(26); if (!((u8)(KEY[10] + KEY[7]) == (u8)((u8)(ROL3(NH[10]) ^ NH[11] ^ 0x86) + (u8)(ROL3(NH[7]) ^ NH[6] ^ 0x58)))) v += 17; } \
    if (n_op[12] >= 17 && n_op[12] % 5 == 4) { SEEN(40); if (!((u8)(KEY[8] ^ KEY[6]) == (u8)((u8)(ROL3(NH[8]) ^ NH[13] ^ 0xE3) ^ (u8)(ROL3(NH[6]) ^ NH[15] ^ 0xD4)))) v += 218; } \
} while (0)
#define TRIGS_13(v) do { \
    if (n_op[13] >= 19 && n_op[13] % 7 == 2) { SEEN(13); if (!((u8)(KEY[13] ^ KEY[2]) == (u8)((u8)(ROL3(NH[13]) ^ NH[0] ^ 0x67) ^ (u8)(ROL3(NH[2]) ^ NH[3] ^ 0x71)))) v += 120; } \
    if (n_op[13] >= 20 && n_op[13] % 4 == 1) { SEEN(27); if (!(KEY[11] == (u8)(ROL3(NH[11]) ^ NH[2] ^ 0x4D))) v += 122; } \
    if (n_op[13] >= 14 && n_op[13] % 2 == 0) { SEEN(41); if (!((u8)(KEY[9] + KEY[12]) == (u8)((u8)(ROL3(NH[9]) ^ NH[4] ^ 0x1F) + (u8)(ROL3(NH[12]) ^ NH[9] ^ 0xB0)))) v += 193; } \
    if (n_op[13] >= 8 && n_op[13] % 4 == 2) { SEEN(47); if (!((u8)(KEY[15] + KEY[7]) == (u8)((u8)(ROL3(NH[15]) ^ NH[14] ^ 0x29) + (u8)(ROL3(NH[7]) ^ NH[6] ^ 0x58)))) v += 12; } \
} while (0)
