// signature of wsprintfA at EXTERNAL:00000012 set: True
// type declared: Registration
// type declared: Product
// 1400150d4 is now: Registration g_reg (132 bytes)
// 140015040 is now: char[16] g_id (16 bytes)
// 140015050 is now: char[64] g_in_name (64 bytes)
// 140015090 is now: char[64] g_in_serial (64 bytes)
// 140015160 is now: char[64] g_about_name (64 bytes)
// 1400151a0 is now: char[64] g_work (64 bytes)
// 140015030 is now: char[4] g_product (4 bytes)
// 140015000 is now: Product * g_table (8 bytes)
// 140001690 is now: int CountLetters(void) (True)
// 1400016c0 is now: void ToUpper(char * s) (True)
// 1400018d0 is now: uint ProductConstant(void) (True)
// 140001760 is now: uint NamePart(void) (True)
// 1400017d0 is now: void IdPart(char * out) (True)
// 140001700 is now: void MakeSerial(char * out) (True)
// 1400012f0 is now: int CheckSerial(void) (True)
// ---- CheckSerial at 1400012f0
int CheckSerial(void)
{
  uint uVar1;
  int iVar2;
  char local_58 [64];
  lstrcpynA(g_reg.name,g_in_name,0x40);
  g_reg.letters = CountLetters();
  uVar1 = 0xffffffff;
  if (2 < g_reg.letters) {
    lstrcpyA(g_about_name,g_reg.name);
    lstrcpynA(g_reg.serial,g_in_serial,0x40);
    ToUpper(g_reg.serial);
    MakeSerial(local_58);
    iVar2 = lstrcmpA(local_58,g_reg.serial);
    uVar1 = (uint)(iVar2 == 0);
  }
  return uVar1;
}
// ---- MakeSerial at 140001700
void MakeSerial(char *out)
{
  uint a;
  char local_48 [40];
  a = NamePart();
  wsprintfA(out,"%lu",a);
  lstrcatA(out,"-TC-");
  IdPart(local_48);
  lstrcatA(out,local_48);
  return;
}
// ---- NamePart at 140001760
uint NamePart(void)
{
  byte *pbVar1;
  uint uVar2;
  uint uVar3;
  char *pcVar4;
  uVar2 = ProductConstant();
  pcVar4 = g_work;
  lstrcpyA(g_work,g_reg.name);
  ToUpper(g_work);
  if (g_work[0] == '\0') {
    uVar3 = 0;
  }
  else {
    uVar3 = 0;
    do {
      if (*pcVar4 != 0x20) {
        uVar3 = (uVar3 + (byte)*pcVar4 * uVar2) - 1;
      }
      pbVar1 = (byte *)(pcVar4 + 1);
      pcVar4 = pcVar4 + 1;
    } while (*pbVar1 != 0);
  }
  return uVar3;
}
// ---- IdPart at 1400017d0
void IdPart(char *out)
{
  byte bVar1;
  byte *pbVar2;
  int iVar3;
  uint uVar4;
  byte local_28 [16];
  lstrcpynA((LPSTR)local_28,g_id,0x10);
  ToUpper((char *)local_28);
  iVar3 = 0;
  while( true ) {
    uVar4 = iVar3 * 0x101 + 0x1505;
    bVar1 = local_28[0];
    pbVar2 = local_28;
    while (pbVar2 = pbVar2 + 1, bVar1 != 0) {
      uVar4 = (uint)pbVar2[-1] ^ uVar4 * 0x21;
      bVar1 = *pbVar2;
    }
    *out = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 & 0x1f];
    out[1] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 >> 5 & 0x1f];
    out[2] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 >> 10 & 0x1f];
    out[3] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 >> 0xf & 0x1f];
    out[4] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 >> 0x14 & 0x1f];
    if (iVar3 == 4) break;
    out[5] = '-';
    out = out + 6;
    iVar3 = iVar3 + 1;
  }
  out[5] = '\0';
  return;
}
