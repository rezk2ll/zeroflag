// ---- FUN_1400012f0 at 1400012f0
/* WARNING: Globals starting with '_' overlap smaller symbols at the same address */
ulonglong FUN_1400012f0(void)
{
  int iVar1;
  ulonglong uVar2;
  CHAR local_58 [64];
  lstrcpynA(&DAT_1400150d4,&DAT_140015050,0x40);
  _DAT_140015154 = FUN_140001690();
  uVar2 = 0xffffffff;
  if (2 < _DAT_140015154) {
    lstrcpyA(&DAT_140015160,&DAT_1400150d4);
    lstrcpynA(&DAT_140015114,&DAT_140015090,0x40);
    FUN_1400016c0(&DAT_140015114);
    FUN_140001700(local_58);
    iVar1 = lstrcmpA(local_58,&DAT_140015114);
    uVar2 = (ulonglong)(iVar1 == 0);
  }
  return uVar2;
}
// ---- FUN_140001700 at 140001700
void FUN_140001700(LPSTR param_1)
{
  char local_48 [40];
  FUN_140001760();
  wsprintfA(param_1,"%lu");
  lstrcatA(param_1,"-TC-");
  FUN_1400017d0(local_48);
  lstrcatA(param_1,local_48);
  return;
}
// ---- FUN_140001760 at 140001760
int FUN_140001760(void)
{
  byte *pbVar1;
  int iVar2;
  int iVar3;
  byte *pbVar4;
  iVar2 = FUN_1400018d0();
  pbVar4 = (byte *)&DAT_1400151a0;
  lstrcpyA(&DAT_1400151a0,&DAT_1400150d4);
  FUN_1400016c0(&DAT_1400151a0);
  if (DAT_1400151a0 == '\0') {
    iVar3 = 0;
  }
  else {
    iVar3 = 0;
    do {
      if (*pbVar4 != 0x20) {
        iVar3 = iVar3 + (uint)*pbVar4 * iVar2 + -1;
      }
      pbVar1 = pbVar4 + 1;
      pbVar4 = pbVar4 + 1;
    } while (*pbVar1 != 0);
  }
  return iVar3;
}
// ---- FUN_1400017d0 at 1400017d0
void FUN_1400017d0(char *param_1)
{
  byte bVar1;
  byte *pbVar2;
  int iVar3;
  uint uVar4;
  byte local_28 [16];
  lstrcpynA((LPSTR)local_28,&DAT_140015040,0x10);
  FUN_1400016c0((char *)local_28);
  iVar3 = 0;
  while( true ) {
    uVar4 = iVar3 * 0x101 + 0x1505;
    bVar1 = local_28[0];
    pbVar2 = local_28;
    while (pbVar2 = pbVar2 + 1, bVar1 != 0) {
      uVar4 = (uint)pbVar2[-1] ^ uVar4 * 0x21;
      bVar1 = *pbVar2;
    }
    *param_1 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 & 0x1f];
    param_1[1] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 >> 5 & 0x1f];
    param_1[2] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 >> 10 & 0x1f];
    param_1[3] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 >> 0xf & 0x1f];
    param_1[4] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 >> 0x14 & 0x1f];
    if (iVar3 == 4) break;
    param_1[5] = '-';
    param_1 = param_1 + 6;
    iVar3 = iVar3 + 1;
  }
  param_1[5] = '\0';
  return;
}
