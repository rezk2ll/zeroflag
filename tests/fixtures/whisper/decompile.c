// ---- FUN_1400011c0 at 1400011c0
void FUN_1400011c0(int param_1)
{
  byte bVar1;
  byte bVar2;
  ushort uVar3;
  uint uVar4;
  byte bVar5;
  char cVar6;
  longlong lVar7;
  ulonglong uVar8;
  ulonglong uVar9;
  
  uVar4 = DAT_140014330 & 7;
  lVar7 = (longlong)param_1;
  uVar3 = *(ushort *)(&DAT_14000e280 + lVar7 * 4);
  bVar1 = (&DAT_14000e282)[lVar7 * 4];
  bVar2 = (&DAT_14000e283)[lVar7 * 4];
  uVar8 = 1;
  if (1 < bVar1) {
    uVar8 = (ulonglong)bVar1;
  }
  cVar6 = -bVar2;
  uVar9 = 0;
  DAT_140014330 = DAT_140014330 + 1;
  do {
    bVar5 = (&DAT_14000e010)[uVar3 + uVar9] ^ bVar2 ^ 0xa5;
    (&DAT_140014030)[uVar9 + uVar4 * 0x60] = (bVar5 << 3 | bVar5 >> 5) + cVar6;
    uVar9 = uVar9 + 1;
    cVar6 = cVar6 + -5;
  } while (uVar8 != uVar9);
  (&DAT_140014030)[(ulonglong)bVar1 + (ulonglong)(uVar4 * 0x60)] = 0;
  return;
}
// ---- FUN_140001260 at 140001260
void FUN_140001260(void)
{
  char *pcVar1;
  
  pcVar1 = (char *)FUN_1400011c0(8);
  puts(pcVar1);
  pcVar1 = (char *)FUN_1400011c0(9);
  puts(pcVar1);
  pcVar1 = (char *)FUN_1400011c0(10);
  puts(pcVar1);
  pcVar1 = (char *)FUN_1400011c0(0xb);
  puts(pcVar1);
  pcVar1 = (char *)FUN_1400011c0(0xc);
  puts(pcVar1);
  return;
}
