// ---- FUN_140001050 at 140001050
bool FUN_140001050(uint param_1,uint param_2,uint param_3)
{
  uint uVar1;
  byte bVar2;
  byte bVar3;
  longlong lVar4;
  
  bVar3 = 0x1f;
  bVar2 = 1;
  lVar4 = 0;
  do {
    uVar1 = param_3;
    param_3 = (uVar1 >> 7 ^ (uVar1 << 5 | uVar1 >> 0x1b) * -0x61c8864f) +
              ((param_1 >> (bVar3 & 0x1f)) + (param_1 << (bVar2 & 0x1f)) ^
              *(uint *)((longlong)&DAT_14000e000 + lVar4)) ^ param_2;
    bVar3 = bVar3 - 5;
    bVar2 = bVar2 + 5;
    lVar4 = lVar4 + 4;
    param_2 = uVar1;
  } while (lVar4 != 0x18);
  return param_3 == 0xc0def00d && uVar1 == 0xffb1e55;
}
// ---- FUN_140001000 at 140001000
uint FUN_140001000(byte *param_1)
{
  byte bVar1;
  uint uVar2;
  byte bVar3;
  
  uVar2 = 0x811c9dc5;
  do {
    bVar1 = *param_1;
    if (bVar1 != 0x20) {
      if (bVar1 == 0) {
        return uVar2;
      }
      bVar3 = bVar1 - 0x20;
      if (0x19 < (byte)(bVar1 + 0x9f)) {
        bVar3 = bVar1;
      }
      uVar2 = (uVar2 ^ bVar3) * 0x1000193;
    }
    param_1 = param_1 + 1;
  } while( true );
}
